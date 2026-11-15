//! mote-client: a native eframe (egui) window. It connects to the daemon socket, subscribes
//! from its saved cursor, shows threads as chat with delivery labels and a typing indicator, renders
//! surfaces inline through mote-ui, and offers a pipeline view. See docs/rfcs/v0.md sections 13
//! and 14.
//!
//! Running this needs a desktop session; native verification screenshots are captured there.

mod app;
mod accessibility;
mod contract;
mod cursor;
mod display_latency;
mod fixture;
mod gallery;
mod matrix_submission;
mod pipeline;
mod state;
mod stream;
mod surface;
mod surface_v1;
mod theme;
mod voice;

#[cfg(test)]
use matrix_submission::submit_matrix;
use std::sync::mpsc;

fn matrix_source(args: &[std::ffi::OsString]) -> Result<Option<String>, String> {
    if args.first().is_none_or(|argument| argument != "--matrix") {
        return Ok(None);
    }
    let usage = "usage: mote-client [--gallery | --fixture <json-path> | --matrix <matrix-path>]";
    let path = args.get(1).ok_or(usage)?;
    if args.len() != 2 {
        return Err(usage.into());
    }
    let path = std::path::PathBuf::from(path);
    std::fs::read_to_string(&path)
        .map(Some)
        .map_err(|error| format!("cannot read matrix source {}: {error}", path.display()))
}

fn main() -> eframe::Result<()> {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let source = match matrix_source(&args) {
        Ok(source) => source,
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(2);
        }
    };
    let chat_state_fixture = match fixture::chat_state(&args) {
        Ok(state) => state,
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(2);
        }
    };
    let fixture = match if source.is_some() || chat_state_fixture.is_some() {
        Ok(None)
    } else {
        fixture::load(args.into_iter())
    } {
        Ok(fixture) => fixture,
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(2);
        }
    };
    let socket = mote_paths::socket_path();
    let (tx, rx) = mpsc::channel();

    let options = eframe::NativeOptions::default();
    eframe::run_native(
        "mote",
        options,
        Box::new(move |cc| {
            let clock = display_latency::InstantClock::shared();
            let live_mode = fixture.is_none() && chat_state_fixture.is_none();
            let host = stream::UnixHostSession::new(&socket);
            let host_cursor = live_mode
                .then(|| {
                    host.verified_client().ok().and_then(|mut client| {
                        cursor::local_host_cursor_from_client(&mut client).ok()
                    })
                })
                .flatten();
            let (cursor_path, loaded_cursor) =
                host_cursor.map_or((None, None), |(path, loaded)| (Some(path), Some(loaded)));
            let cursor_seq = loaded_cursor.as_ref().map_or(0, |loaded| loaded.seq);
            let cursor_warning = loaded_cursor.and_then(|loaded| loaded.warning);
            if live_mode {
                let benchmark_host = host.clone();
                let benchmark_clock = clock.clone();
                let benchmark_tx = tx.clone();
                let benchmark_repaint = cc.egui_ctx.clone();
                std::thread::spawn(move || {
                    stream::run_benchmark(
                        &benchmark_host,
                        benchmark_tx,
                        benchmark_clock,
                        move || benchmark_repaint.request_repaint(),
                    );
                });
                let sock = socket.clone();
                let stream_clock = clock.clone();
                let repaint = cc.egui_ctx.clone();
                let stream_host = host.clone();
                std::thread::spawn(move || {
                    if let Some(source) = source {
                        let submission_host = stream_host.clone();
                        stream::run_pinned(
                            stream_host,
                            &sock,
                            "main",
                            cursor_seq,
                            tx,
                            stream_clock,
                            move || repaint.request_repaint(),
                            move || {
                                if let Err(error) = matrix_submission::submit_matrix_for_host(
                                    &submission_host,
                                    &source,
                                ) {
                                    eprintln!("{error}");
                                    std::process::exit(2);
                                }
                            },
                        );
                    } else {
                        stream::run_pinned(
                            stream_host,
                            &sock,
                            "main",
                            cursor_seq,
                            tx,
                            stream_clock,
                            move || repaint.request_repaint(),
                            || {},
                        );
                    }
                });
            }
            let mut app = app::MoteApp::new(
                cc,
                host,
                rx,
                fixture,
                chat_state_fixture,
                clock,
                cursor_warning,
            );
            app.set_cursor_path(cursor_path);
            Ok(Box::new(app))
        }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::OsString;

    #[test]
    fn chat_state_fixture_is_not_matrix_submission() {
        let args = vec![OsString::from("--chat-state"), OsString::from("typing")];
        assert_eq!(matrix_source(&args).unwrap(), None);
        assert_eq!(
            fixture::chat_state(&args).unwrap(),
            Some(fixture::ChatStateFixture::Typing)
        );
    }

    #[test]
    fn rejected_matrix_submission_still_opens_chat_for_logged_diagnostic() {
        use std::io::{BufRead, BufReader, Write};
        let path = std::env::temp_dir().join(format!("mote-rejected-matrix-{}.sock", std::process::id()));
        let listener = std::os::unix::net::UnixListener::bind(&path).unwrap();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut line = String::new();
            BufReader::new(stream.try_clone().unwrap()).read_line(&mut line).unwrap();
            let request: serde_json::Value = serde_json::from_str(&line).unwrap();
            writeln!(stream, "{}", serde_json::json!({"id":request["id"], "result":{
                "ok":false,"diagnostics":[{"code":"E_PARSE_INCOMPLETE"}]
            }})).unwrap();
        });
        let result = submit_matrix(&path, "screen {");
        server.join().unwrap();
        std::fs::remove_file(path).ok();
        assert!(result.is_ok(), "structured rejection must reach the chat: {result:?}");
    }

    #[test]
    fn matrix_flag_loads_utf8_source() {
        let path = std::env::temp_dir().join(format!(
            "mote-client-matrix-{}-{}.matrix",
            std::process::id(),
            std::thread::current().name().unwrap_or("test")
        ));
        std::fs::write(&path, "screen { text \"hello\" }").unwrap();
        let args = vec![OsString::from("--matrix"), path.clone().into_os_string()];

        assert_eq!(
            matrix_source(&args).unwrap().as_deref(),
            Some("screen { text \"hello\" }")
        );
        std::fs::remove_file(path).ok();
    }

    #[test]
    fn non_matrix_arguments_are_left_for_fixture_loading() {
        assert_eq!(matrix_source(&[]).unwrap(), None);
        assert_eq!(matrix_source(&[OsString::from("--gallery")]).unwrap(), None);
    }

    #[test]
    fn malformed_matrix_arguments_show_usage() {
        for args in [
            vec![OsString::from("--matrix")],
            vec![
                OsString::from("--matrix"),
                OsString::from("one"),
                OsString::from("two"),
            ],
        ] {
            assert!(matrix_source(&args).unwrap_err().contains("usage:"));
        }
    }
}
