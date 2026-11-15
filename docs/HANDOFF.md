# Current development handoff

Updated 2026-11-15 in America/Los_Angeles. This file is a replacement snapshot.

## Current work

The previous session goal was cleared. The owner activated MTX-01 through MTX-04 and requested a
Sol 6.1 Medium implementer. The first slice is MTX-01 and MTX-02, beginning with the Talk shell,
vertical button padding, and existing materialization. The plan is in `docs/rfcs/matrix-talk-results.md`.
The publish worktree is `/private/tmp/mote-matrix-main-20261115`, based on remote `main` at
`72f2c7c`. The implementation and first verification ran in `/private/tmp/mote-matrix-talk-20261114`
on `b539cc9`. The primary checkout has unrelated changes.
Sol 6.1 Medium task `matrix_talk_build` finished its patch after the owner's one-hour pause. The
shared stage, Mac and iPad shell wiring, padded button renderer, directed ring-to-line particle
travel, and read-only iPad fallback are in the worktree. Its last client check output reached
`wgpu` in command session 58477. Cargo preserved diagnostics for missing imports in Mac and iPad
shell code. Both imports were restored. Focused Rust tests and native visual evidence remain open.
The replay manifest parses as four distinct scripted requests. The existing paired inference
XCUITest now includes a Talk to retained Results smoke journey. It has not run on the Simulator.
No model calls ran. The owner now wants Gemini free-tier responses captured for fixture replay
and local inference kept off. The capture script is in `matrix/tools`. The daemon replay test
accepts a captured corpus through `MOTE_MATRIX_REPLAY_FIXTURE`.
The driver owns `moted/tests/fixtures/matrix-result-replay.json` and its daemon replay test.
A shared target directory stopped progressing. A fresh target at `/private/tmp/mote-matrix-focused-target`
completed the first workspace test pass with Homebrew Rust and Cargo 1.99.1. The render regressions
found by the first focused run were fixed. The 100 shared renderer tests, 110 Mac client tests,
216 daemon tests, public page examples and scripted inference test passed. The current-toolchain
Clippy run stopped on existing gateway lints. On remote `main` base `72f2c7c`, Rust and Cargo
1.89.0 passed `cargo test --workspace --locked` with 976 passed and 21 ignored and passed
`cargo clippy --workspace --locked -- -D warnings`. The target is `/private/tmp/mote-matrix-ci-target`.
The Mac was locked when preview was attempted, so the temporary fixture process was closed without
a capture.

Hermes is configured to read `GEMINI_API_KEY`. The project environment, Hermes instance files,
launch configuration and running gateway contained no usable value. The supported alternate
vault integrations were not enabled. No credential was copied, printed or transmitted.

Two public pages now have pared-down source snapshots, Matrix list and table markup, and v0
preview trees. They are separate from the synthetic Gemini capture. New compiler tests compare
actual lowering to the preview trees, prove rebinding uses fresh rows, and keep instruction-like
page text inert. Read-only template admission normalizes validated source and refuses actions and
unvetted literal strings. Scoped persistence and native downvote wiring remain open.
The daemon rejects a candidate whose base result revision changed while generation was running.
The regression test passed for the initial call and repair. The iPad composer uses the selected
thread. The paired inference test generates its activation data inside the test fixture directory
and pins its scripted server to that fake digest, so it needs no live model attestation.

## Current verified batch

P2V-08 is complete. Voice is a first-class Matrix surface with bounded redacted status, partial
speech and speaking text. The macOS daemon compiles every voice state and handles the Matrix
toggle action. The iPad immediate renderer shows the same Matrix control and state replacement,
with the circling avatar rendered beneath it and reduced-motion behavior preserved.

The dedicated native iOS Simulator journey passed in active and reduced-motion modes and captured
all four expected screenshots. Public Matrix compilation, strict host-protocol decoding, redaction,
bounded status text and client-core gallery behavior are covered by Rust tests.

Earlier Phase 2 harness, native runtime, browser, memory, voice protocol, speech supervisor and
speech reply work remains as recorded in its criterion evidence. OpenCode and SQLite remain the
defaults. The Tencent adapter is optional. This Mac still has no local Whisper model, so a live
production Start reports Unavailable rather than pretending capture is active.

## Verification state

On 2026-11-15, `node --test matrix/tools/capture-gemini-fixtures.test.mjs` passed three tests on
Node 24.20.0 and macOS 26.6.2 (25G83). The fake transport covered three synthetic decisions,
free-tier confirmation, missing credentials, quota refusal, unexpected output and duplicate
decision keys. A CLI invocation without `GEMINI_API_KEY` refused before making a request or
creating an output directory. No Gemini response exists yet. `git diff --check` passed.

The pull requests, flights, prose and invalid result were replayed from authored responses
through the real daemon and compiler. The test exercises existing host item bindings. Live
source bindings and actions remain open for MTX-03.
Native QA uses only the dedicated iOS 27.0 Simulator `AD276088-B211-487B-BDE5-13F739DDA20D`
with Xcode 27.2. An explicit macOS SDK for the Rust host linker fixed `libSystem` lookup in the
native harness. An initial run found the keyboard covered Send. The fixed native run passed in
dark mode with Talk, retained Results, typing, successful result, one repair, terminal invalid
output and prose fallback. Five screenshots are in `/private/tmp/mote-matrix-native-final-20261115`.
The simulator was shut down after the run. The other Simulator and physical iPad were untouched.

`cargo test --workspace` and `cargo clippy --workspace -- -D warnings` passed on 2026-10-20 after
the P2V-08 implementation. Workspace tests required local loopback permission. The dedicated
native Simulator voice journey passed on iOS 27 with Xcode 27.1.

Preserve the owner's untracked `.DS_Store`, `.superpowers/` and Tencent target directory. Preserve
all unrelated modified files.

## Shared link crates (2026-10-21)

`mote-gateway` now takes base32, local-range rules and the Noise primitives (patterns, chunked
framing, PSK derivation, handshake builder, key helper) from `agent-link-core` in the
agent-engine repository, pinned by Git revision with default features off so Mote keeps its own
rusqlite 0.31 device store. The prologue `mote-gateway-v1`, the `MOTE1` prefix, the wire format,
pairing, device store, session binding and server are unchanged. The Overseer and Mote vector
fixtures are untouched and still pass. `cargo test --workspace` (961 tests) and
`cargo clippy --workspace -- -D warnings` passed. Overseer has not been changed.

## Next action

Capture the three synthetic responses once a key from a Free Gemini project is available as
`GEMINI_API_KEY`. Keep local inference off. Collect Mac, landscape, Reduce Motion and live voice
evidence. Connect approved
read-only browser data to typed result bindings, then wire scoped templates and downvotes.
P2V-09 and P2V-10 remain open. Physical iPad microphone and external Apple checks remain deferred.
