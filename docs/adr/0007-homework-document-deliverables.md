# 0007. Math and document deliverables

- Status: Proposed
- Date: 2026-12-21
- Deciders: Roland
- Related: [0005 grading](0005-homework-grading.md), [0006 runner](0006-homework-code-execution.md), [0010 imports](0010-lecture-notes-ux.md) (shares DOCX conversion)

## Context and problem statement

Deliverables can be math (Typst or LaTeX) or documents (Markdown, DOCX, PPTX,
XLSX, PDF). The grader needs to read them. Should LaTeX and Typst be compiled? How
are office files read? Should the agent get text, images, or both? Which converters
can be used, and what are their licenses?

What exists:

- `ctx.documents.toMarkdown`: PDF (pdfjs, no OCR) and strict UTF-8; "HTML/DOCX are not
  converted"; 25 MiB file cap and 2 MiB Markdown cap; one conversion at a time across plugins
  ([`docs/plugin-authoring.md`](../plugin-authoring.md#uploaded-documents),
  [`src/server/plugin-documents.ts`](../../src/server/plugin-documents.ts)).
- PDF page rendering to images (pdfjs and Skia) for the `visual` tool
  ([`src/agent/tools/pdf-figure.ts`](../../src/agent/tools/pdf-figure.ts)) and the PDF reader
  ([`src/agent/tools/pdf-read.ts`](../../src/agent/tools/pdf-read.ts)), and a Vision model slot.
- The sandbox image is `node:26-bookworm` plus Chromium; no Python libraries, TeX, Typst,
  LibreOffice or pandoc.

## Candidate tools (licenses checked December 2026)

| Need | Tool | License | Notes |
| --- | --- | --- | --- |
| Typst → PDF | [Typst CLI](https://github.com/typst/typst) | Apache-2.0 | Single binary, fast, sandboxed by design (no shell-escape). |
| LaTeX → PDF | TeX Live (Debian `texlive-*`) | Mixed free licenses (LPPL, GPL, others) | Large (hundreds of MB to several GB). Must run with shell-escape off, in the runner. |
| LaTeX → PDF | [Tectonic](https://github.com/tectonic-typesetting/tectonic) | MIT | Self-contained, but downloads packages on first use (needs network or a pre-warmed cache). |
| DOCX, PPTX, XLSX → Markdown | [MarkItDown](https://github.com/microsoft/markitdown) | MIT | Python; wraps mammoth, python-pptx, openpyxl and pandas. |
| DOCX → HTML/Markdown | mammoth (JS or Python) | BSD-2-Clause | DOCX only. |
| Any → any | pandoc | GPL-2.0-or-later | Mature, broad. GPL is compatible with AGPL-3.0 as a separately invoked program. |
| Office → PDF (for page images) | LibreOffice headless | MPL-2.0 | Very large; best fidelity for layout and slides. |

## Decision drivers

- The grader must see what the learner sees: layout matters for slides and reports, while text matters for content.
- Cost: images cost far more tokens than text.
- Safety: compiling untrusted LaTeX is code execution.
- Image size and AGPL compatibility for an upstream core plugin.

## Considered options

1. **Text-first**: convert every document to Markdown (MarkItDown) and compile Typst/LaTeX to PDF and then to text. The agent grades the text; page images are added only for criteria that need layout (for example "slides are readable").
2. **Images-first**: render everything to PDF and then to page images; the Vision model grades.
3. **Source-only**: grade `.typ`, `.tex` and `.md` source; read office files as text; no compilation.

## Pros and cons of the options

- 1 is cheap and works for most criteria; layout criteria get targeted images. It needs MarkItDown (Python) and the compilers in the runner.
- 2 has the best fidelity but is expensive per page, and needs LibreOffice for office files.
- 3 is the cheapest, but a LaTeX file that doesn't compile would still look fine, and the agent can't check rendered math or slides.

## Recommendation

Option 1. Compile Typst and LaTeX **in the runner** ([0006](0006-homework-code-execution.md)),
and report compile failure as a rubric gate. Use MarkItDown in the runner for
DOCX/PPTX/XLSX. Render PDF pages to images only for criteria tagged `needsVisual`, with a
page cap. Propose upstream, separately, that `ctx.documents.toMarkdown` gain DOCX
support (lecture notes imports need it too, [0010](0010-lecture-notes-ux.md)).

## Open questions

1. LaTeX: full TeX Live (large, offline) or Tectonic (small, needs network or a cache)? Or Typst only in v1?
2. Is LibreOffice (large) wanted for visual grading of slides and documents, or is text plus a learner-exported PDF enough? An option: require a PDF export alongside PPTX or DOCX.
3. Maximum pages rendered as images per submission (for example 10)?
4. Should spreadsheets be graded on values only, or also formulas (MarkItDown gives values; openpyxl can read formulas)?
