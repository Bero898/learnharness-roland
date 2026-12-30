import type { App } from "./app.ts";
import type { Lecture, TranscriptRef, TranscriptSource } from "./model.ts";
import { youtubeAt } from "./times.ts";
import { clock, FORMAT_LABELS, passages } from "./transcripts.ts";
import { button, confirmDelete, el, externalLink, message, openForm, type Form } from "./ui.ts";

/** Anything else would only fail in the converter, with a less clear reason. */
const READABLE = /\.(?:srt|vtt|txt|md|markdown|pdf)$/i;
const ACCEPT = ".srt,.vtt,.txt,.md,.markdown,.pdf";
const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** The lecture's one transcript with its source, or the learner's description. */
export function mountTranscript(container: HTMLElement, app: App, first: Lecture, signal: AbortSignal) {
  const { ui, store } = app;
  const lectureId = first.id;
  const root = el("div", "lh-lecture-notes-scroll");
  const picker = el("input");
  picker.type = "file";
  picker.accept = ACCEPT;
  picker.hidden = true;
  picker.setAttribute("aria-label", "Transcript file");
  const problem = el("p", "lh-lecture-notes-problem");
  problem.setAttribute("role", "alert");
  const content = el("div", "lh-lecture-notes-stack");
  root.append(problem, content, picker);
  container.append(root);
  let lecture = first;
  let drawn: { key: string; scope: AbortController } | undefined;
  signal.addEventListener("abort", () => { drawn?.scope.abort(); root.remove(); }, { once: true });

  /** The source fields, shared by adding a transcript and correcting its source. */
  function sourceFields(form: Form, draft: Required<TranscriptSource>) {
    const text = (label: string, key: keyof TranscriptSource, placeholder: string) => form.field(label, slot => {
      const input = ui.mountInput(slot, { label, value: draft[key], placeholder, onChange(value) { draft[key] = value; input.update({ value }); } }, { signal: form.signal });
      return input;
    });
    const source = text("Source link (optional)", "sourceUrl", "https://ocw.mit.edu/…");
    text("Licence (optional)", "licence", "CC BY-NC-SA 4.0");
    return source;
  }
  function addTranscript(file?: File) {
    const replacing = !!lecture.transcript;
    const draft = { text: "", sourceUrl: "", licence: "" };
    openForm(ui, signal, { title: `${replacing ? "Replace" : "Add"} transcript`, submitLabel: `${replacing ? "Replace" : "Add"} transcript`, destructive: replacing, build(form) {
      if (replacing) form.body.append(el("p", undefined, "This replaces the lecture's current transcript. It can't be undone."));
      if (file) form.body.append(el("p", "lh-lecture-notes-muted", file.name));
      const area = file ? undefined : form.field("Transcript", slot => {
        const input = ui.mountTextarea(slot, { label: "Transcript", value: "", rows: 10, onChange(value) { draft.text = value; input.update({ value }); } }, { signal: form.signal });
        return input;
      });
      const source = sourceFields(form, draft);
      (area ?? source).focus();
      return async () => {
        const { text, sourceUrl, licence } = draft;
        if (!file) return store.setTranscript(lectureId, { text, pdf: false, notices: [], sourceUrl, licence });
        const { markdown, notices } = await app.toMarkdown(file, { signal: form.signal });
        // The same test as the converter's, which only then adds page markers.
        const pdf = /\.pdf$/i.test(file.name) || await file.slice(0, 5).text() === "%PDF-";
        return store.setTranscript(lectureId, { text: markdown, pdf, name: file.name, notices, sourceUrl, licence });
      };
    } });
  }
  picker.addEventListener("change", () => {
    const file = picker.files?.[0];
    picker.value = "";
    if (!file) return;
    problem.textContent = READABLE.test(file.name) ? "" : `${file.name}: Only SRT, VTT, text, Markdown and PDF files can be used as a transcript.`;
    if (!problem.textContent) addTranscript(file);
  }, { signal });

  function describe() {
    let draft = lecture.description ?? "";
    openForm(ui, signal, { title: "Describe the lecture", submitLabel: "Save", build(form) {
      form.body.append(el("p", "lh-lecture-notes-muted", "What is it about, and what should you know after it? Bullet points are fine."));
      form.field("Description", slot => {
        const input = ui.mountTextarea(slot, { label: "Description", value: draft, rows: 10, onChange(value) { draft = value; input.update({ value }); } }, { signal: form.signal });
        return input;
      }).focus();
      return () => store.saveDescription(lectureId, draft);
    } });
  }

  function drawEmpty(scope: AbortSignal) {
    const row = el("div", "lh-lecture-notes-row");
    button(ui, row, { label: "Upload transcript", onClick: () => picker.click() }, scope);
    button(ui, row, { label: "Paste transcript", onClick: () => addTranscript() }, scope);
    content.append(el("p", "lh-lecture-notes-muted", "Add this lecture's transcript as an SRT, VTT, text, Markdown or PDF file, or paste it."), row);
    const about = el("section", "lh-lecture-notes-stack lh-lecture-notes-section");
    about.append(el("h3", undefined, "No transcript?"), el("p", "lh-lecture-notes-muted", "Describe the lecture instead: its topics and what it should teach you."));
    if (lecture.description) {
      const text = el("div");
      about.append(text);
      ui.mountMarkdown(text, { text: lecture.description }, { signal: scope });
    }
    const edit = el("div", "lh-lecture-notes-row");
    about.append(edit);
    button(ui, edit, { label: lecture.description ? "Edit description" : "Describe the lecture", onClick: describe }, scope);
    content.append(about);
  }
  function drawTranscript(transcript: TranscriptRef, scope: AbortSignal) {
    const row = el("div", "lh-lecture-notes-row"), source = el("p", "lh-lecture-notes-muted");
    const anchor = el("span", "lh-lecture-notes-button");
    row.append(anchor);
    ui.mountButton(anchor, { label: "Replace", variant: "outline", size: "sm", onClick: () => { ui.openMenu(anchor, { label: "Replace transcript", items: [
      { key: "upload", label: "Upload a file", onSelect: () => picker.click() }, { key: "paste", label: "Paste text", onSelect: () => addTranscript() },
    ] }, { signal: scope }); } }, { signal: scope });
    button(ui, row, { label: "Edit source", onClick: () => {
      const draft = { sourceUrl: transcript.sourceUrl ?? "", licence: transcript.licence ?? "" };
      openForm(ui, signal, { title: "Transcript source", submitLabel: "Save", build(form) {
        sourceFields(form, draft).focus();
        return () => store.saveTranscriptSource(lectureId, draft);
      } });
    } }, scope);
    button(ui, row, { label: "Remove", onClick: () => confirmDelete(ui, signal, "Remove transcript?", "This permanently removes the transcript from this lecture. Your notes don't change.",
      "Remove transcript", () => store.deleteTranscript(lectureId)) }, scope);
    source.append(`${transcript.name ?? "Pasted text"} (${FORMAT_LABELS[transcript.format]}), added ${when.format(new Date(transcript.retrievedAt))}. Source: `,
      transcript.sourceUrl ? externalLink(transcript.sourceUrl, new URL(transcript.sourceUrl).hostname) : "not given", `. Licence: ${transcript.licence ?? "not given"}.`);
    content.append(source, row);
    for (const notice of transcript.notices) content.append(el("p", "lh-lecture-notes-muted", notice));
    const text = el("div", "lh-lecture-notes-transcript", "Loading…");
    content.append(text);
    store.readTranscript(lectureId).then(({ cues }) => {
      if (scope.aborted) return;
      text.replaceChildren(...passages(cues).map(cue => {
        const passage = el("p");
        if (cue.startSec !== undefined) {
          const href = youtubeAt(lecture.video?.url, Math.floor(cue.startSec)), label = clock(cue.startSec);
          passage.append(href ? externalLink(href, label) : el("span", "lh-lecture-notes-muted", label), " ");
        }
        passage.append(cue.text);
        return passage;
      }));
    }, error => { if (!scope.aborted) text.textContent = message(error); });
  }
  function update(next: Lecture) {
    lecture = next;
    const key = JSON.stringify([next.transcript, next.description, next.video?.url]);
    if (drawn?.key === key) return;
    drawn?.scope.abort();
    drawn = { key, scope: new AbortController() };
    content.replaceChildren();
    if (next.transcript) drawTranscript(next.transcript, drawn.scope.signal); else drawEmpty(drawn.scope.signal);
  }
  update(first);
  return { update };
}
