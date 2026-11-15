use mote_client_core::{
    talk_stage::VoicePresentation,
    voice_avatar::{VoiceAction, VoiceState},
};
use std::{sync::mpsc, time::Duration};

#[derive(Default)]
pub(crate) struct VoiceRuntime {
    pub status: VoicePresentation,
    worker: Option<(mpsc::Sender<VoiceAction>, mpsc::Receiver<VoicePresentation>)>,
}

impl VoiceRuntime {
    pub fn start(host: crate::stream::UnixHostSession, ctx: egui::Context) -> Self {
        let (command, requests) = mpsc::channel::<VoiceAction>();
        let (update, statuses) = mpsc::channel();
        std::thread::spawn(move || {
            let mut request = None;
            let mut connection = None;
            let mut previous = None;
            loop {
                if connection.is_none() {
                    connection = host.verified_client().ok();
                }
                let voice = connection
                    .as_mut()
                    .and_then(|client| read_status(client, request));
                if voice.is_none() {
                    connection = None;
                }
                let status = voice.unwrap_or_else(|| VoicePresentation {
                    state: VoiceState::Unavailable,
                    notice: "Voice is unavailable on this Mac.".into(),
                });
                let interval = if status.state.is_animated() {
                    120
                } else {
                    1500
                };
                if previous.as_ref() != Some(&status) {
                    previous = Some(status.clone());
                    if update.send(status).is_err() {
                        return;
                    }
                    ctx.request_repaint();
                }
                request = match requests.recv_timeout(Duration::from_millis(interval)) {
                    Ok(action) => Some(action),
                    Err(mpsc::RecvTimeoutError::Timeout) => None,
                    Err(mpsc::RecvTimeoutError::Disconnected) => return,
                };
            }
        });
        Self {
            worker: Some((command, statuses)),
            ..Self::default()
        }
    }

    pub fn refresh(&mut self) {
        if let Some((_, updates)) = &self.worker {
            if let Some(status) = updates.try_iter().last() {
                self.status = status;
            }
        }
    }

    pub fn action(&self, action: VoiceAction) {
        if let Some((commands, _)) = &self.worker {
            let _ = commands.send(action);
        }
    }
}

fn read_status(
    client: &mut mote_ipc::Client,
    action: Option<VoiceAction>,
) -> Option<VoicePresentation> {
    if let Some(action) = action {
        if let Ok(status) = client.call(action.method(), serde_json::json!({})).ok()? {
            return VoicePresentation::from_wire(status).ok();
        }
    }
    let status = client
        .call("voice.state", serde_json::json!({}))
        .ok()?
        .ok()?;
    VoicePresentation::from_wire(status).ok()
}

pub(crate) fn reduced_motion() -> bool {
    std::env::var_os("MOTE_REDUCE_MOTION").is_some_and(|value| value == "1")
        || system_reduced_motion()
}

#[cfg(not(target_os = "macos"))]
fn system_reduced_motion() -> bool {
    false
}

#[cfg(target_os = "macos")]
fn system_reduced_motion() -> bool {
    use std::ffi::{c_char, c_void};

    #[cfg(target_arch = "aarch64")]
    type ObjcBool = bool;
    #[cfg(not(target_arch = "aarch64"))]
    type ObjcBool = i8;

    #[link(name = "AppKit", kind = "framework")]
    extern "C" {}

    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> *mut c_void;
        fn sel_registerName(name: *const c_char) -> *const c_void;
        fn objc_msgSend();
    }

    unsafe {
        let object: unsafe extern "C" fn(*mut c_void, *const c_void) -> *mut c_void =
            std::mem::transmute(objc_msgSend as *const ());
        let boolean: unsafe extern "C" fn(*mut c_void, *const c_void) -> ObjcBool =
            std::mem::transmute(objc_msgSend as *const ());
        let workspace = object(
            objc_getClass(c"NSWorkspace".as_ptr()),
            sel_registerName(c"sharedWorkspace".as_ptr()),
        );
        let enabled = boolean(
            workspace,
            sel_registerName(c"accessibilityDisplayShouldReduceMotion".as_ptr()),
        );
        #[cfg(not(target_arch = "aarch64"))]
        let enabled = enabled != 0;
        enabled
    }
}
