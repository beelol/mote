# Current development handoff

Updated 2026-11-15 in America/Los_Angeles.

## Gemini fixture replay

The owner saved the dedicated Mote Personal Agent key in `~/.config/mote/gemini.env` with
owner-only permissions. `GEMINI_API_KEY` from the process environment also works. The development
wrapper opens the key only when a request needs a live call. The app and daemon stay local-only.

`matrix/tools/capture-gemini-fixtures.mjs` keeps the newest five validated live responses for
an exact request in `~/.cache/mote/gemini-fixtures/responses.sqlite`. `--cache` samples a full
history at random and uses live responses for cold requests only when `--free-tier-confirmed`
and a key are available. Without that confirmation it opens the history read-only. Each
successful request updates history even if a later request in the batch fails. Both the key
and generated cache are outside Git.

Five real capture batches ran against Gemini 3.5 Flash-Lite in the dedicated Free-tier Mote
project. All 15 synthetic calls validated as five samples each for PRs, flights and prose.
The following key-free replay recorded three cache hits. Its manifest is at
`/private/tmp/mote-gemini-history-verified-20261115/matrix-result-gemini.json` and passed the real
daemon's scripted `fixture_results_follow_the_production_inference_and_commit_path` test.

On Node 24.20.0 and macOS 26.6.2 (25G83), `node --test matrix/tools/capture-gemini-fixtures.test.mjs`
passed five. On Rust and Cargo 1.89.0, `cargo test --workspace --locked` recorded 976 passed,
21 ignored. `cargo clippy --workspace --locked -- -D warnings` and `git diff --check` passed.
The publish worktree is `/private/tmp/mote-matrix-main-20261115`. Preserve the primary checkout
and its unrelated changes.

## Matrix and voice

Commit `f996c32` added the shared macOS and iPad voice screen, result transitions, the keyboard
fix, two public-page examples and read-only template admission. The paired portrait dark-mode
Simulator journey passed with scripted replies and five screenshots. Its evidence is under
`/private/tmp/mote-matrix-native-final-20261115`. Test criteria and evidence are linked in the
root README and `docs/rfcs/matrix-talk-results.md`.

P2V-08 is complete. Mote owns audio and uses the Matrix voice bindings to display bounded,
redacted status. The live microphone check still needs the local Whisper model. P2V-09 and
P2V-10 remain open. The pinned `agent-link-core` gateway refactor is on main at `72f2c7c`.

## Next action

Collect Mac, landscape, Reduce Motion and live voice evidence for the shared stage. Connect
approved read-only browser data to typed result bindings, then wire scoped templates and
downvotes. Physical iPad microphone checks and a new TestFlight build remain deferred.
