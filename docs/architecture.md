# Architecture and decisions

## Baseline (2026-12-31)

The web files are recovered unchanged from the first deployment archive; its app.mjs includes the synthetic `?sample` chart and diagnostics.html includes a GPU/CPU test. The regression script is recovered from the original development directory. No managed-host identity/configuration or private imagery is included.

- `web/index.html`, `style.css`, `app.mjs`: controls, camera acquisition, canvas staging and display, crop UI and scheduler. The main thread captures and transfers RGBA bytes to the worker. The reported `ms` is the worker-side elapsed processing time, not end-to-end frame latency.
- `web/worker.mjs`: dedicated Web Worker for CPU or GPU processing. It retains a GPU engine and falls back to CPU if GPU initialization or rendering fails.
- `web/core.mjs`: CPU port of FauveEdit 1.0.04.001. Canonical reference for histogram, hue shifts, inversion, luma filtering, crop and PNG metadata. Gaussian blur is separable, clamped-border convolution in source pixels (sigma), with final byte quantization. No equivalence to Photoshop Gaussian radius has been established.
- `web/gpu.mjs`: WebGPU implementation. GPU exactness remains to be verified across devices.
- `web/diagnostics.html`: synthetic cropped image, exact comparison without blur, comparison with blur. Existing count is differing array entries rather than differing pixels; improve diagnostics separately.
- `web/tests/regression.mjs`: compare original C++ reference output with JavaScript CPU pixels using local FauveEdit fixtures; `pngjs` is a development-only dependency.

## Design rationale and constraints

Browser delivery is intentional: shared code across iOS, Android and desktop platforms without native distribution infrastructure. Detect WebGPU capabilities rather than assuming hardware support. Use `web/` for the portable code, and introduce platform-specific implementations only if necessary. A static HTTPS host and offline PWA are preferred. Preserve existing hosting until a migration is tested.

Canonical output correctness is more important than a GPU optimization. Keep the CPU reference and verify changes against it. Optimizations should not change default visual behavior silently. Favor explicit tests for cropping, histogram counts, levels bounds, hue wrapping, inversion, rounding, Gaussian and GPU/CPU parity.

Blur should remain expressed in source pixels, as requested. Larger radii and more efficient algorithms are desired, but approximations need image-quality comparisons. Resolution changes can affect Fauve output even when composition is identical.

Live preview should remain unrestricted by default; a frame-rate limiter may be optional. Preserve the ability to process full available camera frame resolution, even when slower. Display scaling is separate from processing resolution.

## Initial device observations and hypotheses

On iPhone, the GPU path produces convincing live output. The user observed approximately 15 ms at 1080p with blur, around 250 ms full frame, and about 5 ms without blur at the tested setting; these are indicative worker timings, not controlled benchmarks. CPU fallback was much slower. Fast slider dragging freezes visible updates even with blur zero; single taps cause minor hiccups. The source already has a worker, a busy/pending scheduler and revision checks: slider events increment revision and results from older revisions are discarded. Continuous input may starve display updates even if frames finish normally. This is a source-based hypothesis requiring instrumentation. Native slider event scheduling and main-thread histogram redraw may also contribute.

Live crop is deliberately disabled in the current code (`reveal` disables controls and `render` passes null crop in live mode). The original rationale is not recorded. Still-image crop works.

Stationary live camera frames can show flame-like shifts; sensor/ISP noise and a changing global histogram are plausible causes. Do not remove this aesthetic effect by default. Temporal histogram smoothing could be an optional experiment.

The manifest declares standalone mode but no service worker exists in the baseline. Offline camera/PWA operation is not verified. Android and desktop compatibility are intended, not yet tested.
