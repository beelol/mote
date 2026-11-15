use crate::accessibility::{self, Value};
use crate::transition::{StrokeRegistry, StructuralId};
use crate::voice_avatar::{VoiceAction, VoiceState};
use egui::{pos2, vec2, Pos2, Sense, Stroke, Ui, Vec2};

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Selection {
    latest: Option<i64>,
    results: bool,
}

impl Selection {
    pub fn observe(&mut self, result: Option<i64>) {
        if self.latest != result {
            self.latest = result;
            self.results = result.is_some();
        }
    }

    pub fn results(&self) -> bool {
        self.results
    }

    pub fn tabs(&mut self, ui: &mut Ui) {
        ui.allocate_ui_with_layout(
            vec2(136.0, 48.0),
            egui::Layout::left_to_right(egui::Align::Center),
            |ui| {
                let talk = tab(ui, "Talk", !self.results);
                let results = ui
                    .add_enabled_ui(self.latest.is_some(), |ui| tab(ui, "Results", self.results))
                    .inner;
                if talk.clicked() || results.clicked() {
                    self.results = results.clicked();
                }
            },
        );
    }
}

pub fn prose(ui: &mut Ui, slot: &'static str, text: &str) {
    if !text.is_empty() {
        egui::ScrollArea::vertical()
            .id_salt(slot)
            .max_height(96.0)
            .show(ui, |ui| {
                let response = ui.label(text);
                accessibility::leaf(
                    ui,
                    response.id,
                    accesskit::Role::Label,
                    Some(text),
                    Value::None,
                    Some(&response),
                );
            });
    }
}

pub fn stop_control(ui: &mut Ui, state: VoiceState) -> bool {
    if state.can_start() {
        return false;
    }
    let label = state.control_label();
    let response = ui.add_sized(
        [104.0, 48.0],
        egui::Button::new(label).stroke(ui.visuals().selection.stroke),
    );
    accessibility::leaf(
        ui,
        response.id,
        accesskit::Role::Button,
        Some(label),
        Value::None,
        Some(&response),
    );
    response.clicked()
}

fn tab(ui: &mut Ui, label: &str, selected: bool) -> egui::Response {
    let color = if selected {
        ui.visuals().text_color()
    } else {
        crate::theme::muted(ui.visuals().dark_mode)
    };
    let response = ui.add_sized(
        [64.0, 48.0],
        egui::Button::new(egui::RichText::new(label).color(color)).frame(false),
    );
    if selected || response.has_focus() {
        let y = response.rect.bottom() - 4.0;
        ui.painter().hline(
            (response.rect.left() + 8.0)..=(response.rect.right() - 8.0),
            y,
            ui.visuals().selection.stroke,
        );
    }
    accessibility::leaf(
        ui,
        response.id,
        accesskit::Role::Button,
        Some(label),
        Value::None,
        Some(&response),
    );
    response
}

#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct VoicePresentation {
    pub state: VoiceState,
    pub notice: String,
}

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct WireVoiceStatus {
    state: VoiceState,
    reason: Option<String>,
    partial_words: Option<String>,
    speaking_line: Option<String>,
}

impl VoicePresentation {
    pub fn from_wire(value: serde_json::Value) -> Result<Self, serde_json::Error> {
        let wire: WireVoiceStatus = serde_json::from_value(value)?;
        let notice = match wire.state {
            VoiceState::Hearing => wire.partial_words.or(wire.reason),
            VoiceState::Speaking => wire.speaking_line.or(wire.reason),
            _ => wire.reason,
        };
        Ok(Self {
            state: wire.state,
            notice: notice.unwrap_or_default(),
        })
    }
}

pub struct TalkStage<'a> {
    pub voice: VoiceState,
    pub line: &'a str,
    pub audio_source: Option<&'a str>,
    pub transition_namespace: egui::Id,
}

impl TalkStage<'_> {
    pub fn draw(self, ui: &mut Ui) -> Option<VoiceAction> {
        let mut strokes = StrokeRegistry::default();
        let outer = ui.available_rect_before_wrap();
        let diameter = (outer.size().min_elem() * 0.52).clamp(32.0, 200.0);
        let diameter = diameter.min((outer.height() - 136.0).max(0.0));
        let gap = (diameter * 0.12).clamp(8.0, 24.0);
        let group_height = diameter + gap * 2.0 + 124.0;
        ui.add_space(((outer.height() - group_height) / 2.0).max(0.0));
        let action = ui.vertical_centered(|ui| {
            let (ring, _) = ui.allocate_exact_size(Vec2::splat(diameter), Sense::hover());
            let accent = ui.visuals().selection.stroke.color;
            let radius = (diameter / 2.0 - 2.0).max(0.0);
            let center = ring.center();
            let ring_stroke = Stroke::new(1.25_f32, accent.gamma_multiply(0.65));
            strokes.line(
                ui,
                StructuralId::new(self.transition_namespace, &[], "talk-ring", 0),
                arc(center, radius, 0.0, std::f32::consts::TAU, 64),
                ring_stroke,
            );

            let state = match self.voice {
                VoiceState::Hearing => "You’re speaking",
                VoiceState::Speaking => "Mote is speaking",
                _ => self.voice.label(),
            };
            ui.add_space(gap);
            let status = ui.heading(state);
            accessibility::leaf(
                ui,
                status.id,
                accesskit::Role::Label,
                Some(state),
                Value::None,
                Some(&status),
            );
            let width = ui.available_width().min(560.0);
            ui.allocate_ui_with_layout(
                vec2(width, 34.0),
                egui::Layout::top_down(egui::Align::Center),
                |ui| {
                    let line = ui.add(
                        egui::Label::new(
                            egui::RichText::new(self.line)
                                .color(crate::theme::muted(ui.visuals().dark_mode)),
                        )
                        .truncate(),
                    );
                    if !self.line.is_empty() {
                        accessibility::leaf(
                            ui,
                            line.id,
                            accesskit::Role::Label,
                            Some(self.line),
                            Value::None,
                            Some(&line),
                        );
                    }
                    if let Some(source) = self.audio_source {
                        let source = format!("Audio on {source}");
                        let label = crate::theme::caption(ui, &source);
                        accessibility::leaf(
                            ui,
                            label.id,
                            accesskit::Role::Label,
                            Some(&source),
                            Value::None,
                            Some(&label),
                        );
                    }
                },
            );
            ui.add_space(gap);

            let start = crate::transition::paint_start(ui);
            let label = self.voice.control_label();
            let mut response = ui.add_sized(
                [132.0, 48.0],
                egui::Button::new(label).stroke(ui.visuals().selection.stroke),
            );
            crate::surface_v1::current_hit_response(ui, &mut response);
            strokes.capture(
                ui,
                self.transition_namespace,
                &[],
                "talk-button",
                start,
                false,
            );
            accessibility::leaf(
                ui,
                response.id,
                accesskit::Role::Button,
                Some(label),
                Value::None,
                Some(&response),
            );

            let reduced = crate::transition::reduced_motion(ui.ctx());
            let show_ring = strokes.finish_with_visibility(
                ui,
                self.transition_namespace,
                StructuralId::new(self.transition_namespace, &[], "talk-ring", 0),
            );
            if !reduced && show_ring && self.voice.is_animated() && radius > 0.0 {
                let (start, length, weight) =
                    voice_arc(self.voice, ui.input(|input| input.time as f32));
                ui.painter().add(egui::Shape::line(
                    arc(center, radius, start, length, 20),
                    Stroke::new(weight, accent),
                ));
                ui.ctx().request_repaint();
            }
            response.clicked().then_some(if self.voice.can_start() {
                VoiceAction::Start
            } else {
                VoiceAction::Stop
            })
        });
        action.inner
    }
}

fn arc(center: Pos2, radius: f32, start: f32, length: f32, segments: usize) -> Vec<Pos2> {
    (0..=segments)
        .map(|step| {
            center + Vec2::angled(start + length * (step as f32 / segments as f32)) * radius
        })
        .collect()
}

fn voice_arc(voice: VoiceState, elapsed: f32) -> (f32, f32, f32) {
    match voice {
        VoiceState::Hearing => (elapsed * 1.5, 0.65 + (elapsed * 6.0).sin() * 0.14, 3.0),
        VoiceState::Speaking => (-elapsed * 2.8, 1.55 + (elapsed * 3.0).sin() * 0.32, 2.0),
        VoiceState::Thinking => (elapsed * 2.5, 0.45, 2.0),
        _ => (elapsed * 0.7, 0.38, 2.0),
    }
}

pub fn stage_rule(ui: &mut Ui) {
    let (rect, _) = ui.allocate_exact_size(vec2(ui.available_width(), 1.0), Sense::hover());
    ui.painter().line_segment(
        [
            pos2(rect.left(), rect.center().y),
            pos2(rect.right(), rect.center().y),
        ],
        ui.visuals().widgets.inactive.bg_stroke,
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(
        ctx: &egui::Context,
        size: Vec2,
        time: f64,
        state: VoiceState,
        line: &str,
    ) -> egui::FullOutput {
        ctx.run(
            egui::RawInput {
                screen_rect: Some(egui::Rect::from_min_size(Pos2::ZERO, size)),
                time: Some(time),
                ..Default::default()
            },
            |ctx| {
                egui::CentralPanel::default().show(ctx, |ui| {
                    assert_eq!(
                        TalkStage {
                            voice: state,
                            line,
                            audio_source: Some("Fixture Mac"),
                            transition_namespace: egui::Id::new("test-talk"),
                        }
                        .draw(ui),
                        None
                    );
                });
            },
        )
    }

    fn paths(output: egui::FullOutput) -> Vec<Vec<Pos2>> {
        output
            .shapes
            .into_iter()
            .filter_map(|clipped| match clipped.shape {
                egui::Shape::Path(path) => Some(path.points),
                _ => None,
            })
            .collect()
    }

    #[test]
    fn talk_circle_stays_centered_and_partial_words_do_not_move_its_geometry() {
        for size in [vec2(834.0, 1210.0), vec2(1210.0, 834.0)] {
            let ctx = egui::Context::default();
            let first = paths(frame(&ctx, size, 1.0, VoiceState::Hearing, "Show me"));
            let next = paths(frame(
                &ctx,
                size,
                1.1,
                VoiceState::Hearing,
                "Show me the latest pull requests",
            ));
            assert_eq!(first.len(), 2);
            assert_eq!(first[0], next[0]);
            assert_ne!(first[1], next[1]);
            assert!((first[0][16].x - size.x * 0.5).abs() <= 1.0);
        }
    }

    #[test]
    fn reduce_motion_leaves_one_static_ring_and_voice_states_move_differently() {
        let ctx = egui::Context::default();
        let size = vec2(834.0, 1210.0);
        let hearing = paths(frame(&ctx, size, 1.0, VoiceState::Hearing, "Show me"));
        let speaking = paths(frame(&ctx, size, 1.0, VoiceState::Speaking, "Okay"));
        assert_ne!(hearing[1], speaking[1]);
        crate::transition::set_reduced_motion(&ctx, true);
        let static_hearing = paths(frame(&ctx, size, 2.0, VoiceState::Hearing, "Show me"));
        let static_speaking = paths(frame(&ctx, size, 3.0, VoiceState::Speaking, "Okay"));
        assert_eq!(static_hearing.len(), 1);
        assert_eq!(static_hearing, static_speaking);
    }

    #[test]
    fn fresh_result_takes_the_stage_and_a_return_to_talk_keeps_the_result() {
        let mut selection = Selection::default();
        assert!(!selection.results());
        selection.observe(Some(10));
        assert!(selection.results());
        selection.results = false;
        selection.observe(Some(10));
        assert!(!selection.results());
        assert_eq!(selection.latest, Some(10));
        selection.observe(Some(12));
        assert!(selection.results());
    }
}
