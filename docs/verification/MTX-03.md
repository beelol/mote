# Matrix result inference

Status: partial. Checked 2026-11-15 on Apple Silicon, macOS 26.6.2 (25G83).

## Public-page results

`cargo test --locked --offline -p matrix-lang --test public_page_results` passed four tests.
The Apple Silicon run used Cargo 1.89.0 and the Homebrew Rust 1.99.1 compiler. It compiled the
Rust release snapshot into a list and the WCAG additions into a comparison table. Both validated
trees matched the checked-in previews. The same markup resolved changed data and represented an
instruction-shaped page string as inert text.

The source facts are in `matrix/examples/public-page-snapshots.json`. Rust release details came
from <https://blog.rust-lang.org/2025/08/07/Rust-1.89.0/>. WCAG details came from
<https://www.w3.org/TR/2024/REC-WCAG22-20241212/#new-features-in-wcag-2-2>.

## Gemini capture and replay

`node --test matrix/tools/capture-gemini-fixtures.test.mjs` passed five tests on Node 24.20.0.
They cover free-tier confirmation, missing credentials, quota refusal, unexpected markup,
duplicate decisions, selection from the newest five per request, and resumed capture after a
partial failure. Replay completed with credential reading and network dispatch disabled.

The checked-in request set covers pull requests, flight options, prose and invalid output.
`cargo test --workspace --locked --offline` passed the daemon's scripted
`fixture_results_follow_the_production_inference_and_commit_path` test with Homebrew Rust and
Cargo 1.99.1. The fixture verified the actual production compiler and commit path and confirmed
that invalid output preserves the current surface.

On 2026-11-15, five runs of `node matrix/tools/capture-gemini-fixtures.mjs --cache
--free-tier-confirmed NEW_DIRECTORY` sent 15 synthetic requests to the dedicated Mote Free-tier
project on Gemini 3.5 Flash-Lite. The history held five validated decisions for each request.
The replay command with `--cache` alone reported `replayed` for all three cases. The production
daemon test passed with `MOTE_MATRIX_REPLAY_FIXTURE` pointing at that generated manifest. The
API key remained in the private environment file and was never printed or stored in a fixture.

The paired iPad inference Simulator test passed with a scripted 14-request sequence. It recorded
14 ledger rows and context packs, and refused three authenticated interactions with an invalid
revision, action or payload. The native test covered ordinary prose, result generation, repair,
terminal failure and preservation of the last valid surface. Approved live browser source
bindings and typed result actions still need work. The daemon added a revision precondition. The
`inferred_result_cannot_replace_a_surface_committed_during_generation` regression test passed
for both the initial generation and repair.
