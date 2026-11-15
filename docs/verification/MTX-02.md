# Matrix stage transitions

Status: partial. Checked 2026-11-15 on Apple Silicon, macOS 26.6.2 (25G83), Xcode 27.2 (27B52).

The existing structural transition renderer takes the shared Talk stage's ring geometry and the
result tree's outlines. Stable geometry remains stationary. The 100 shared renderer tests passed
with Homebrew Rust and Cargo 1.99.1 in `cargo test --workspace --locked --offline`. They include
the new target on the first frame, midpoint particles and the settled outline, plus Reduce Motion.
The earlier focused run failed four checks around the new button geometry. The revised renderer
keeps padding inside the button outlines and preserves the full 48-point touch target. Transition
tests now locate each painted border from its associated label, then check its actual geometry.

The paired iPad inference XCUITest `testInferredSurfaceSuccessRetryPreservationAndFallback`
passed in normal motion on the iOS 27.0 iPad Simulator. It entered Talk with voice off and
returned to the retained result. It then verified normal replacement, a recoverable rejection and
preservation of the previous result. Five screenshots are in the result bundle at
`/private/tmp/mote-matrix-native-final-20261115/native.xcresult`.
Native first, midpoint and final frames and touch evidence in both motion modes remain open.
