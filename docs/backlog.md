# Initial backlog

These are the initial issues, now tracked in [GitHub Issues](https://github.com/victimofleisure/FauveCam/issues). Use the issue tracker for current status, discussion and acceptance criteria; this file records the initial scope. Priorities are provisional; do not implement multiple unrelated issues in one commit.

## [P0: Prevent slider-driven display starvation](https://github.com/victimofleisure/FauveCam/issues/1)

Instrument parameter revisions, worker submissions/completions, UI events and displayed frames. Rapidly drag hue and luma sliders with blur disabled. Maintain one in-flight frame and coalesce updates; permit a valid latest-completed live frame to display despite newer parameter revisions, without displaying stale sources or modes. Test final value convergence, rapid drag responsiveness, and static image behavior on iPhone.

## [P0: Validate GPU against CPU](https://github.com/victimofleisure/FauveCam/issues/2)

Improve the existing diagnostics with differing-pixel and maximum channel error, histogram mismatch, dimensions, and separate CPU/GPU timings. Cover multiple parameter configurations and edge cases, with and without blur. Run on actual target devices. Verify exactness before algorithm optimizations.

## [P1: Enable live crop](https://github.com/victimofleisure/FauveCam/issues/3)

Allow a fixed crop rectangle in live mode, with correct full-frame/preview coordinate mapping. Histograms must use only the selected region. Establish behavior across camera resolution/orientation changes (normalized coordinates are a candidate). Verify crop creation, clearing, and capture.

## [P1: Fullscreen viewfinder](https://github.com/victimofleisure/FauveCam/issues/4)

Tap image to enter and leave a control-free black-background viewfinder. Preserve aspect ratio with letterboxing as needed; avoid changing processing resolution. Suppress toggling during crop selection. Test both orientations and iOS standalone/browser presentation.

## [P1: Offline PWA](https://github.com/victimofleisure/FauveCam/issues/5)

Add service worker and deterministic local asset caching, version/upgrade strategy, installation and camera permissions. Verify launch, WebGPU, camera, media import and export with network disabled after initial installation. Preserve existing deployment until verified.

## [P1: Optimize Gaussian and extend range](https://github.com/victimofleisure/FauveCam/issues/6)

Keep sigma in source pixels. Increase max from 8 to approximately 32 (provisional), with useful low-end precision. Benchmark GPU stages, power/thermal behavior, and full-resolution processing. Investigate optimized separable convolution and box-blur approximation without silently sacrificing visual/numerical quality; compare with CPU and real inputs privately. Photoshop radius equivalence remains unverified.

## [P2: Optional preview frame-rate limiter](https://github.com/victimofleisure/FauveCam/issues/7)

Leave unrestricted operation default. Offer optional caps to reduce power/thermal load; no frame backlog. Confirm responsiveness under load.

## [P2: Platform compatibility](https://github.com/victimofleisure/FauveCam/issues/8)

Test supported Android WebGPU browsers, desktop browsers, camera negotiation, CPU fallback, and runtime limits. Record hardware, browser, actual frame dimensions and measured throughput. Avoid separate codebases unless necessary.

## [P2: Optional temporal stabilization experiment](https://github.com/victimofleisure/FauveCam/issues/9)

Investigate noise-induced flame-like fluctuations on stationary subjects; compare original with optional temporal histogram averaging. Preserve the original effect and allow stabilization to be disabled.

## [P2: Publishing and source continuity](https://github.com/victimofleisure/FauveCam/issues/10)

Use this GitHub repository as the canonical source. Establish a repeatable static deployment (e.g. GitHub Pages) after confirming hosting access. Keep the currently working prototype available during migration. Do not publish private images or managed-host configuration.
