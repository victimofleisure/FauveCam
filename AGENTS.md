# FauveCam contributor and agent instructions

FauveCam is the browser-based implementation of Chris Korda's Fauve color transformation algorithm. Preserve the existing project's correctness and creative workflow.

- The repository is the authoritative source of project continuity. Read README.md, docs/architecture.md, and the relevant GitHub issue before editing.
- Keep tasks small and independently testable. Commit each logical change separately, record rationale and verification in the issue, and avoid unrelated refactors.
- Keep browser code in web/. Preserve the portable HTML/CSS/JavaScript/WGSL architecture; do not make platform-specific branches without a demonstrated need.
- Keep the CPU implementation as the numerical reference. Compare the GPU output, histograms and crop dimensions to it; use the FauveEdit reference regression when available.
- Never commit or distribute private input/output image pairs, local test photographs, camera captures, credentials, or hosting configuration that contains private identifiers. Use generated fixtures for public tests.
- Do not silently change algorithm semantics, blur units (source pixels), or licensing. Document tradeoffs and platform-specific limitations.
- Keep image processing local; no image uploads or remote analytics.
- Test before claiming a fix, and explicitly distinguish browser/device-tested results from untested hypotheses.
