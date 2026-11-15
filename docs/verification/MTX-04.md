# Matrix template reuse

Status: partial. Checked 2026-11-15 on Apple Silicon, macOS 26.6.2 (25G83).

`cargo test --locked --offline -p matrix-lang --test public_page_results` passed four tests
using Cargo 1.89.0 and the Homebrew Rust 1.99.1 compiler. The template cases confirmed that
equivalent formatting produces the same admitted source, that fresh rows resolve on reuse,
and that unvetted literal text, unknown bindings and controls cannot enter a reusable template.

User and realm scope, persistent reuse, stale-feedback rejection and downvote invalidation need
live wiring and verification. See `docs/rfcs/matrix-talk-results.md` for the remaining checks.
