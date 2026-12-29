# 0007. Math and document deliverables

- Status: Proposed (all questions answered by Roland, 2026-12-29; awaiting acceptance)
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

## Decision outcome (Roland, 2026-12-29)

Option 1, **text-first**.

- **Typst and LaTeX** are both supported in v1 and compiled **in the runner**
  ([0006](0006-homework-code-execution.md)), offline, with LaTeX shell-escape off. A
  compile failure is a rubric gate.
- **TeX Live set:** a mid-size Debian selection, not the full distribution. Proposed:
  `texlive-latex-extra` and `texlive-science`. On Ubuntu 24.04 these install about
  440 MB with their dependencies, against about 7.4 GB for `texlive-full` (measured with
  `apt-get --no-install-recommends`, 2026-12-29). Debian bookworm's sizes will differ
  somewhat. A document that needs a package outside the set fails to compile, so the
  brief states which packages are available.
- **DOCX, PPTX, XLSX** are read as text with MarkItDown in the runner. **No LibreOffice.**
  When a criterion depends on looks, the assignment also asks for a **PDF export** as a
  deliverable.
- **Page images** are rendered from PDFs only for criteria tagged `needsVisual`, at most
  **10 pages per submission** by default, editable in settings.
- **Spreadsheets** are graded on **values and formulas**: MarkItDown gives the values and
  openpyxl reads the formulas.

## Consequences

- The runner image needs Python with MarkItDown and openpyxl, the Typst binary and the
  TeX Live set, on top of the v1 language toolchains.
- The grader never sees the layout of an office file unless a PDF export is handed in,
  and it cannot verify that the export matches the office file beyond comparing text.
- openpyxl does not calculate formulas. Values are the ones the spreadsheet program last
  saved, so a file written by a script may have formulas without values.
- Separate upstream proposal: DOCX support in `ctx.documents.toMarkdown`, which lecture
  notes imports need too ([0010](0010-lecture-notes-ux.md)).
