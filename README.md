# FauveCam

Real-time camera and image processing application implementing Chris Korda’s Fauve color transformation algorithm using WebGPU. Designed for mobile photography and visual experimentation.

FauveCam is a portable browser application, adapted from [FauveEdit](https://github.com/victimofleisure/FauveEdit). All camera and image processing is local. The UI, CPU reference, dedicated processing worker, and GPU shaders require no runtime third-party dependencies.

## Run on your phone

Open [FauveCam](https://victimofleisure.github.io/FauveCam/) in Safari or a compatible browser once GitHub Pages is enabled. Choose **Open image** to process an existing photograph or **Live camera** to preview the camera. All image processing stays on your device.

The repository owner must select **GitHub Actions** as the source in Settings → Pages, then run the **Deploy FauveCam to GitHub Pages** workflow if necessary. Subsequent pushes to `main` run the synthetic tests before publishing the browser assets.

## Run locally

Serve `web/` as static files, for example:

```sh
python -m http.server 8000 --directory web
```

Open `http://localhost:8000/`. Camera access and WebGPU require a secure context (localhost or HTTPS), a compatible browser/device, and camera permission. Use `?sample` for a synthetic smoke-test chart and `/diagnostics.html` for a WebGPU/CPU comparison. Offline installation is planned, not complete.

## Test

```sh
npm test
npm install
npm run test:reference -- /path/to/FauveEdit/FauveTest
```

The first command tests synthetic data with Node.js. The second test requires the original FauveEdit regression PNGs, kept outside this repository. A baseline run against FauveEdit 1.0.04.001 on 2026-12-31 produced zero differing RGB pixels out of 42,749 (217 × 197). The browser GPU comparison has not yet been verified on the target device.

## Development

See [AGENTS.md](AGENTS.md), [architecture](docs/architecture.md), and [initial backlog](docs/backlog.md). Do not commit private image collections or camera captures.

License: GPL-2.0-or-later, following the original source headers; the GPL v3 text is retained from the original project.
