# Native Matrix Talk stage

Status: partial. Checked 2026-11-15 on Apple Silicon, macOS 26.6.2 (25G83), Xcode 27.2 (27B52).

Mac and paired iPad now share the egui Talk stage. The initial stage leaves capture off. The
composer is outside the stage and remains mounted between Talk and Results. iPad routes typed
requests to the selected thread and labels voice with its selected Mac. Headless tests passed for
the placement and speaker states of the circle, including stable placement during partial speech.

`cargo test --workspace --locked --offline` on the preceding gateway revision passed the 100 shared
renderer tests and the 110 Mac client tests with Homebrew Rust and Cargo 1.99.1. The desktop
visual check was blocked by Mac lock. The native Xcode build on the dedicated simulator initially
failed because the host linker could not find `libSystem`. An explicit macOS SDK for the host
linker recovered the build. The first paired run found that the keyboard covered Send. The next
build reserved the overlap from UIKit's keyboard frame before laying out the composer.

The `native_inferred_success_retry_preservation_and_prose_fallback` test passed with the dedicated
iOS 27.0 iPad Simulator in dark mode. It opened Talk with voice off, found Start voice, returned to
the retained result, and typed and sent all four messages through the native keyboard. The
XCUITest took 62.857 seconds. The full harness took 110.20 seconds. Its result bundle and build
logs are under `/private/tmp/mote-matrix-native-final-20261115`. Voice start, permission and
fallback, landscape keyboard clearance, and pending approval access still need native evidence.
