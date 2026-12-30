# Lecture Notes

Enable **Lecture Notes** in **Settings → Core plugins**, then open it from the sidebar. Create a **course** and add its **lectures**, or create a lecture on its own. A lecture has a title, an optional number in its course, an optional link to its video, and a label you set by hand: Planned, Watching or Watched. The app keeps only the link; the video plays elsewhere.

Each lecture has one **My notes** document, with the same Markdown editor as [Session Notes](../session-notes/README.md): it autosaves after 500 ms, and if the notes changed elsewhere it keeps your draft and asks what to do. When the video link is a YouTube link, a time typed as `[12:34]` or `[1:02:03]` opens the video at that moment. Times are optional.

**Imported** holds notes made elsewhere: Markdown, text or PDF, up to 25 MiB per file. The app converts each file to Markdown (at most 2 MiB of text) without a model, and there is no OCR, so scanned pages are skipped. Each import stays a separate document that you can read or remove, and it never changes your own notes. The original file is not kept.

**Transcript** holds the lecture's one transcript: an SRT, VTT, text, Markdown or PDF file, or pasted text, including text copied from a video site's transcript panel. The app keeps the times when there are any, joins the captions into passages of about half a minute, and shows the source link, licence and date you added it. With a YouTube link, each time opens the video there. A new transcript replaces the old one after you confirm. The app never downloads captions from YouTube. Without a transcript, you can describe the lecture instead.

Deleting a lecture asks first, then permanently deletes its notes, imported documents and transcript. Deleting a course keeps its lectures, without a course.

Nothing here is sent to a model or added to the knowledge graph.

## Data

Everything is under `<learning data>/core-plugin-data/lecture-notes/`:

```text
courses.json                                # courses and lectures, format version 1
lectures/<lectureId>/notes.md               # your notes, as plain Markdown
lectures/<lectureId>/imported/<id>.md       # each import, converted
lectures/<lectureId>/transcript.json        # the transcript, one cue per line
```

A damaged `courses.json`, or one from a newer version, is refused and left unchanged.

## Develop

From a LearnHarness checkout, run `npm run plugins:setup` and `npm run plugins:build-core`, then use a scratch learning-data directory. `npm --prefix plugins/lecture-notes test` covers the records, storage, transcript formats, editor source ranges and typed times. After staging the Core packages, `npm --prefix plugins/lecture-notes run test:browser` drives the page in local Chrome (`CHROME_PATH` if needed). The design is recorded in [ADRs 0009 to 0013](../../docs/adr/README.md), and later phases in the [plan](../../docs/lecture-notes-implementation-plan.md).
