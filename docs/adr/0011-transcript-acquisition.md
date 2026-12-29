# 0011. Transcript acquisition

- Status: Proposed (main questions answered by Roland, 2026-12-29; two details open)
- Date: 2026-12-21
- Deciders: Roland
- Related: [0009 data model](0009-lecture-notes-data-model.md), [0012 gap analysis](0012-notes-transcript-gap-analysis.md), [0013 privacy and backup](0013-lecture-notes-privacy-and-backup.md), [lecture notes vision](../lecture-notes-vision.md)

## Context and problem statement

The gap analysis ([0012](0012-notes-transcript-gap-analysis.md)) needs the
words spoken in a lecture. Roland watches lectures from MIT OpenCourseWare,
Stanford and others, mostly on YouTube. How does LearnHarness get a transcript
**without violating any site's terms**?

What exists today:

- Fetching: [`src/agent/tools/web.ts`](../../src/agent/tools/web.ts) (`web_fetch`,
  Readability to Markdown) and [`pdf-read.ts`](../../src/agent/tools/pdf-read.ts)
  (`web_fetch_pdf`, 25 MB cap) go through
  [`safe-fetch.ts`](../../src/agent/tools/safe-fetch.ts), which allows only public
  internet addresses. These are researcher tools, not a transcript importer.
- Uploads: `POST /api/graph/import` and the plugin helper
  `ctx.documents.toMarkdown` accept PDF and UTF-8 text up to 25 MiB
  ([`docs/architecture.md`](../architecture.md#notes-and-source-organization),
  [`docs/plugin-authoring.md`](../plugin-authoring.md#uploaded-documents)). `.srt` and
  `.vtt` files are UTF-8 text, so they already pass this path, but nothing parses their
  timestamps.
- Local speech recognition: managed Parakeet TDT 0.6B v3 via sherpa-onnx
  ([`docs/parakeet-model.md`](../parakeet-model.md)). It is built for dictation:
  16 kHz mono PCM from the browser recorder, at most ten minutes per recording
  (`DICTATION_MAX_PCM_BYTES` in [`src/core/dictation.ts`](../../src/core/dictation.ts),
  enforced in [`src/server/batch-stt.ts`](../../src/server/batch-stt.ts)).

## What the sources allow (researched December 2026)

| Source | What is available | Terms |
| --- | --- | --- |
| **YouTube Data API v3** `captions.download` | Caption tracks | "Calling this method requires permission to edit the video's captions", with OAuth scope `youtube.force-ssl` or `youtubepartner` ([docs](https://developers.google.com/youtube/v3/docs/captions/download)). Unchanged on the page last updated 2026-12-03 (re-checked 2026-12-21). In practice only the channel owner or their delegates. **Not usable** for third-party lectures. |
| **YouTube website** (scraping, timedtext endpoints, libraries such as `youtube-transcript-api`, `yt-dlp`) | Auto and manual captions, audio | YouTube's Terms of Service forbid accessing the service "using any automated means (such as robots, botnets or scrapers)" except public search engines or with prior written permission, and forbid downloading content except "as expressly authorized by the Service" ([terms](https://www.youtube.com/terms), effective 2023-12-15). `youtube-transcript-api` itself says it "uses an undocumented part of the YouTube API" and that YouTube blocks most cloud-provider IPs ([README](https://github.com/jdepoix/youtube-transcript-api)). Re-checked 2026-12-21: since 2025–2026 YouTube's caption endpoint expects a BotGuard-generated Proof-of-Origin token bound to the video; without it the endpoint returns HTTP 200 with an empty body, so scrapers fail silently ([DEV Community, June 2026](https://dev.to/jamhimself/why-your-youtube-transcript-scraper-started-returning-empty-strings-and-how-to-fix-it-in-2026-20ed)). Cloud-server users are told to route through rotating residential proxies to avoid IP blocks ([library issue #593](https://github.com/jdepoix/youtube-transcript-api/issues/593)), which is itself evasion. **Excluded**: violates ToS and is fragile. |
| **YouTube "Show transcript" panel, copied by hand** | Transcript text, often with timestamps | Viewing in the normal player is permitted use; LearnHarness would only receive text the learner pastes. This is a user upload (row below), not a LearnHarness integration. Whether personal copying is permitted is the learner's own judgement. |
| **MIT OpenCourseWare** | Many course video pages offer an official **`.srt`** caption download (for example [6.0001 lecture 1](https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/resources/flgjisf3l78/)); some courses offer transcript **PDFs** (for example [15.371](https://ocw.mit.edu/courses/15-371-innovation-teams-fall-2024/resources/ocw_15371_video_04_v2_transcript_pdf)) and downloadable video. | OCW materials are **CC BY-NC-SA 4.0** ([OCW terms](https://ocw.mit.edu/terms)): personal, non-commercial study use with attribution is fine. The OCW file name embeds the YouTube video id, which lets us link an OCW transcript to the YouTube video being watched. |
| **Other universities (Stanford Online, etc.)** | Varies: some publish captions or slides; many publish only on YouTube. | Per-site terms. No general integration; user upload or local ASR. |
| **Local ASR (Parakeet) on audio the learner provides** | Machine transcript with timestamps | Model CC BY 4.0, runtime Apache-2.0 ([`parakeet-model.md`](../parakeet-model.md)). Legal only when the learner obtained the audio legitimately, for example OCW's downloadable videos. Ripping audio from YouTube is excluded for the same ToS reason as scraping. |
| **Gemini API with a YouTube URL** (for comparison only) | Video understanding of public YouTube videos | An official Google path (preview; public videos only; free-tier limit 8 h of video per day, per [Gemini docs](https://ai.google.dev/gemini-api/docs/video-understanding)). It needs a Google API key and sends the lecture to Google; LearnHarness's configured provider here is Claude. Listed so the trade-off is visible, not recommended. |

## Decision drivers

- No ToS violations, no scraping, no undocumented endpoints.
- Works inside Roland's Docker sandbox (no host files, browser-only access, image rebuilt from the Dockerfile).
- Timestamps where possible, so notes and transcript can be aligned ([0010](0010-lecture-notes-ux.md)).
- Cheap: no extra paid APIs by default.
- Upstream-ready: nothing that only works for one person's setup.

## Considered options

These are not mutually exclusive. The question is which ones to build, and in which phase.

1. **User upload** of `.srt`, `.vtt`, `.txt`, `.md` or `.pdf` transcripts (including text pasted from YouTube's transcript panel).
2. **Official-source fetch from OCW**: given an OCW resource URL, fetch the page through `safeFetch`, find the official `.srt` or transcript PDF link, and download it.
3. **Local ASR with Parakeet** on an audio or video file the learner uploads.
4. **YouTube captions** through any route (Data API or scraping).
5. **Gemini video understanding** as an optional provider.
6. **No transcript**: the learner describes the lecture, and the comparison works from that (added by Roland, 2026-12-29).

## Pros and cons of the options

### 1. User upload

- Good, because it works for every source and needs no network or terms analysis in the app.
- Good, because SRT and VTT parsing is small, and the existing UTF-8 and PDF upload limits already apply.
- Bad, because the learner has to find and download the file.
- Neutral: pasted YouTube panel text has `m:ss` timestamps on separate lines; a tolerant parser can recover them.

### 2. OCW official fetch

- Good, because it is the official source, CC BY-NC-SA licensed, and timestamped (SRT).
- Good, because it reuses `safeFetch` and the PDF reader.
- Bad, because OCW page structure can change; the link finder needs a clear failure ("no transcript link found, upload it instead").
- Bad, because it covers only OCW. Each further site would need its own terms check.

### 3. Local ASR (Parakeet)

- Good, because it is private (runs on the LearnHarness server) and free per use.
- Bad, because the current pipeline accepts only ten minutes of 16 kHz PCM from the browser. A lecture (about 50 to 80 minutes) needs decoding (for example `ffmpeg`, which is not in the sandbox image), resampling, chunking with overlap, and a background job.
- Bad, because the model is about 670 MB and lives under the learning-data directory, which creates a backup problem (see [0013](0013-lecture-notes-privacy-and-backup.md)).
- Bad, because a large uploaded video (hundreds of MB) exceeds the 25 MiB upload caps; it needs a separate streaming upload.
- Bad, because CPU-only transcription of an hour of audio takes minutes in a container.

### 4. YouTube captions

- Bad, because the Data API only lets editors of a video download its captions, and every other route breaks the Terms of Service.
- **Recommended to reject** outright, and to record that rejection.

### 5. Gemini

- Good, because it is official and needs no download.
- Bad, because it adds a second provider and key, sends the video to Google, and is preview-only.

### 6. Description by the learner

- Good, because it works for every lecture and raises no terms or licence question.
- Bad, because the app then knows only what such a lecture *usually* covers, not what this one said. The report must say so ([0012](0012-notes-transcript-gap-analysis.md)).

## Decision outcome (Roland, 2026-12-29)

The app looks for a lecture's material in this order:

1. **Upload or paste** (option 1): SRT, VTT, plain text, Markdown and PDF, plus a "paste
   transcript" box.
2. **The lecture's own open course material** (option 2, widened). The learner pastes a
   course link, or the app **searches the web** for the course page and shows what it found,
   with source and licence, for the learner to confirm. Files are downloaded automatically
   **only from MIT OCW** (`ocw.mit.edu`), whose terms are checked above. For any other site
   the learner gets the link and uploads the file.
3. **A description by the learner** (option 6) when there is no transcript.

**Rejected: option 4.** YouTube captions are never fetched, by any route.
**Left out of v1: option 3** (Parakeet on uploaded audio). Option 5 (Gemini) is out of scope.

## Consequences

- No ffmpeg, long-audio pipeline or large uploads are needed in v1.
- The documented plugin API (upstream 0.9.3) gives plugins **no access to the app's web
  search** ([`docs/plugin-authoring.md`](../plugin-authoring.md)). Searching therefore needs
  a small host change. It also needs a search service set up in the app
  ([`docs/architecture.md`](../architecture.md#file-access-and-external-services)). Without
  either, the learner pastes the course link.
- A search query contains the course and lecture title, and goes to that search service.

## Open questions

1. ~~YouTube caption routes~~ (answered: never fetched).
2. ~~Parakeet~~ (answered: not in v1).
3. Should a lecture hold several transcripts with one marked primary, or exactly one? Recommended: exactly one in v1; a new upload replaces it after a confirmation.
4. ~~Finding open material~~ (answered: web search with confirmation, automatic download from OCW only).
5. Should attribution (source URL, licence, retrieval date) be stored and shown with every fetched transcript? Recommended: yes, because CC BY-NC-SA requires attribution when sharing.
