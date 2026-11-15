# Matrix Talk and results

The owner approved a near-black Vector mockup with warm monospace text, thin red outlines,
one centered circle in Talk, and a quiet full-stage Matrix result. Add a little more vertical
space inside button outlines. Keep horizontal spacing close to the mockup. The bottom strip in
the mockup illustrates the motion. The app should show the actual red particles moving between
changed strokes. The original board is the generated image
`exec-1377c9eb-75e6-4a45-84d3-8e587630e399.png` in the 2026-11-14 conversation.

## MTX-01 and MTX-02

Use the existing Rust egui shell and Vector tokens. Share the Talk stage and circle between
Mac and paired iPad. Entering Talk alone leaves the microphone off. Keep Start/Stop, a plain
voice state, the current partial or spoken line, and a bottom composer. Give Hearing and
Speaking visibly distinct ring motion from existing authoritative voice states. Reduce Motion
keeps the circle static. Show the selected Mac as the audio source where it could be mistaken
for the iPad. Keep text entry usable while offline or if voice is denied or unavailable. Keep
approval decisions accessible across stage changes. Retain the current gallery and diagnostics.

The main stage switches between Talk and the latest valid committed Matrix result. A result
can take the stage when ready. The user can return to Talk without losing the result or draft.
Use the shared structural transition state across stage changes, including sampled circle strokes
when Talk is exchanged. Changed strokes move as red square particles and settle in 120 ms.
Update paint geometry and hit regions immediately. Stable strokes and partial text updates stay
steady. Reduce Motion swaps immediately with the existing outline pulse. Make the smallest
renderer changes needed. The circle and microphone authority belong to the trusted shell.
Matrix does not acquire coordinates, styling or audio syntax. Keep visible button height in sync
with layout measurement and preserve existing minimum touch targets and focus behavior.

Verify with real native Mac and paired iPad Simulator captures for Talk, Hearing, Speaking,
result replacement and return in portrait and landscape as applicable. Use deterministic voice
fixtures where microphone capture is unavailable. Capture first, midpoint and settled frames,
show the new control accepting input on the first frame, then repeat with Reduce Motion.
Verify text entry, unavailable voice and pending approvals with shell transitions. Record
partial evidence when a native check could not be run.

## MTX-03

Start with the production parser, typed resolver, validation, and committed surface path. Give
the local generator bounded host-owned datasets. Use plain prose when structure does not help.
Provide landscape and narrow result layouts from the existing layout words. Use compact rows
with meaningful state and source for PRs, and route, times, stops and total price for flights.
If needed, add a small immutable consumer version for stable keyed rows and parameterized,
allowlisted actions. Preserve v1 decoding and fallbacks. Derive row identity and provenance
from the host. Read and open requests use host-validated targets. Outward actions use the
existing approval boundary. Provider connections and actual booking can be separate later work.

Use several different scripted request and response pairs to test prose, PRs, flights and
invalid output with the existing local generation path. Fixtures use example data, are redacted,
and replay without credentials. The owner permits the Gemini API free tier for opt-in test
sampling with synthetic inputs. Follow AGENTS.md for provider scope, keys and ledger accounting.
Verify data changes actually change the rendered content, the prior result survives invalid output,
and an action is scoped to the exact committed revision and selected host.

### Capture and replay Gemini samples

Use Node 24 or later and a Gemini API key from a project marked Free in Google AI Studio. Set
`GEMINI_API_KEY` in the environment or save `GEMINI_API_KEY=...` in the owner-only file
`~/.config/mote/gemini.env`. Run from the repository root. Use a new output directory per run.

```sh
node matrix/tools/capture-gemini-fixtures.mjs --cache --free-tier-confirmed /private/tmp/mote-gemini-sample-01
node matrix/tools/capture-gemini-fixtures.mjs --cache /private/tmp/mote-gemini-replay
MOTE_MATRIX_REPLAY_FIXTURE=/private/tmp/mote-gemini-replay/matrix-result-gemini.json \
  cargo test -p moted --bin moted fixture_results_follow_the_production_inference_and_commit_path
```

Run the first command with a new output directory until all three requests have five accepted
responses. By default the tool calls Gemini and keeps the newest five valid responses for each
exact request. With `--cache`, a request with five samples picks one of them at random. Requests
with fewer than five still need `--free-tier-confirmed` and a key. Once the history is full, the
second command replays without reading the key or calling Gemini. Changing the request body,
model, or expected decision starts a separate history. Pass `--history-dir` to use an alternate
owner-only cache directory. The default is `~/.cache/mote/gemini-fixtures`.

The intentionally invalid response stays authored. `model-calls.jsonl` records status, token
counts and timing for live calls and `replayed` for cache hits. The cache holds request digests
and validated decisions. Earlier valid samples in a partial batch count toward the next run.
The daemon replay test uses the production parser and a scripted loopback server.

### Public page fixtures

The Rust 1.89 release announcement becomes a summary list. The selected WCAG 2.2 additions become
a comparison table. The retained facts are paraphrased and source URLs stay visible. The source
programs only bind typed host values, so unusual page strings remain text. These snapshots are
separate from the synthetic corpus sent to Gemini.

```matrix
screen {
  text page.title
  table from page.rows {
    column "Criterion" .name
    column "Level" .detail
  }
  text page.source
}
```

```sh
cargo test -p matrix-lang --test public_page_results
cargo run -p mote-client -- --fixture matrix/examples/page-summary-list.v0.json
cargo run -p mote-client -- --fixture matrix/examples/page-comparison-table.v0.json
```

The fixture path replays a public result through Matrix's v0 validator and renderer. The daemon
currently provisions browser sessions for explicitly configured loopback fixtures. A live public
page journey needs host-managed read origins and paths, bounded extraction, and production source
bindings. Only allowlisted display values enter the surface. Browser node references, form values,
credentials, and executable page content stay outside this dataset. Opening a selected source
needs a versioned action contract and a host-validated target.

### Delivery checks

| Slice | Verify before closing |
|---|---|
| Talk and results | Mac and paired Simulator use the same ring states, padded controls, keyboard clearance, retained draft and visible Stop. Approvals stay reachable. |
| Motion | Capture Talk to result and back at first, midpoint and settled frames. The next control works on frame one. Text-only updates leave strokes steady. Repeat with Reduce Motion. |
| Page to UI | Use the approved browser read path and a bounded, source-labelled dataset. Cover an empty page, a prose-only answer, hostile page text, provider failure and stale results. |
| Result actions | Start with read-only rows. Bind an open action to a host-validated URL, host and exact committed revision. Route outward changes through existing approvals. |
| Overlapping results | A slow initial answer or repair must preserve a Matrix result committed since generation began. Test both responses without invoking a model. |
| Template feedback | Save source, scope, intent and contract identity. Verify reload, fresh data rebinding, compatible version, first regeneration after downvote and repeated or stale feedback. |
| Shipping | Run both workspace gates with scripted responses. Compare native captures to the mockup. Record evidence and push only the verified slice. |

## MTX-04

Use `matrix_lang::template::ReadOnlyTemplate` to admit and normalize a candidate. It permits
bound display values and vetted static copy inside supported read-only layouts. Store only that
source and its digest. Scope by host-owned account, realm, intent and manifest/contract identity.

Persist the active revision and a downvote tombstone in SQLite. Bind each visible result revision
to the exact template digest that produced it. Check the current committed revision and its
scope before accepting feedback. In one transaction, record the tombstone and invalidate the
active use of that digest. Recheck the tombstone when an in-flight generation finishes so it
cannot reintroduce the same normalized layout. Reparse, rebind and revalidate on each hit.
Handle a miss by generating normally. Keep rendered data, credentials and approval decisions
outside the template store.

Verify reuse after restart with fresh data, distinct task kinds, schema changes, invalid source,
different scopes, and a stale or duplicate downvote. After a downvote show a newly generated
layout when one validates. Record decisions and evidence in `docs/verification/MTX-04.md`.
