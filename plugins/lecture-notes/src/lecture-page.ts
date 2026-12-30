import type { PluginWidgetHandle, PluginSelectProps } from "learnharness-plugin-api";
import { deleteLecture, editLecture, STATUS_LABELS, type App } from "./app.ts";
import { STATUSES, type Lecture, type LectureStatus } from "./model.ts";
import { mountImports } from "./imports-pane.ts";
import { mountNotes } from "./notes-pane.ts";
import { youtubeAt } from "./times.ts";
import { mountTranscript } from "./transcript-pane.ts";
import { button, el, externalLink } from "./ui.ts";

type Pane = "notes" | "imports" | "transcript";

/** One lecture: its video link and label, my notes, the imports and the transcript. */
export function mountLecturePage(container: HTMLElement, app: App, lectureId: string, signal: AbortSignal): void {
  const { ui, store } = app;
  const root = el("div", "lh-lecture-notes lh-lecture-notes-page");
  const header = el("header", "lh-lecture-notes-header");
  const top = el("div", "lh-lecture-notes-row"), details = el("div", "lh-lecture-notes-row");
  const course = el("span", "lh-lecture-notes-muted"), heading = el("h2");
  const video = el("span"), status = el("span"), actions = el("span", "lh-lecture-notes-row");
  const problem = el("p", "lh-lecture-notes-problem");
  problem.setAttribute("role", "alert");
  const tabs = el("div"), body = el("div", "lh-lecture-notes-body");
  button(ui, top, { label: "All lectures", variant: "ghost", onClick: () => app.open(null) }, signal);
  top.append(course);
  details.append(video, status, actions);
  header.append(top, heading, details, problem, tabs);
  root.append(header, body);
  container.append(root);
  signal.addEventListener("abort", () => root.remove(), { once: true });

  const current = () => store.library?.lectures.find(lecture => lecture.id === lectureId);
  button(ui, actions, { label: "Edit", onClick: () => { const lecture = current(); if (lecture) editLecture(app, signal, lecture); } }, signal);
  button(ui, actions, { label: "Delete", onClick: () => { const lecture = current(); if (lecture) deleteLecture(app, signal, lecture); } }, signal);

  let pane: Pane = "notes";
  let mounted: { key: string; scope: AbortController; update?(lecture: Lecture): void } | undefined;
  signal.addEventListener("abort", () => mounted?.scope.abort(), { once: true });
  const imports = mountImports(app, lectureId);
  function showPane(lecture: Lecture) {
    // A new video link changes where typed times lead, so it reopens the editor.
    const key = pane === "notes" ? `notes ${lecture.video?.url ?? ""}` : pane;
    if (mounted?.key === key) { mounted.update?.(lecture); return; }
    mounted?.scope.abort();
    mounted = { key, scope: new AbortController() };
    if (pane === "notes") mountNotes(body, ui, app.notes(lectureId), seconds => youtubeAt(lecture.video?.url, seconds), mounted.scope.signal);
    else if (pane === "imports") imports.show(body, mounted.scope.signal);
    else mounted.update = mountTranscript(body, app, lecture, mounted.scope.signal).update;
  }

  let statusControl: PluginWidgetHandle<PluginSelectProps> | undefined, tabControl: PluginWidgetHandle<PluginSelectProps> | undefined;
  async function setStatus(value: string) {
    const lecture = current();
    if (!lecture) return;
    statusControl?.update({ value });
    try {
      await store.saveLecture({ id: lecture.id, title: lecture.title, status: value as LectureStatus,
        ...(lecture.courseId ? { courseId: lecture.courseId } : {}), ...(lecture.number === undefined ? {} : { number: lecture.number }),
        ...(lecture.video ? { videoUrl: lecture.video.url } : {}) });
    } catch (error) {
      if (!signal.aborted) statusControl?.update({ value: current()?.status ?? lecture.status });
      throw error;
    }
  }
  store.observe(({ library, error }) => {
    problem.textContent = error ?? "";
    if (!library) return;
    const lecture = current();
    if (!lecture) { app.notes.discard(lectureId); app.open(null); return; } // Deleted, here or in another window.
    const inCourse = library.courses.find(item => item.id === lecture.courseId);
    course.textContent = inCourse ? `${inCourse.title}${lecture.number === undefined ? "" : ` · Lecture ${lecture.number}`}` : "";
    heading.textContent = lecture.title;
    video.replaceChildren(lecture.video ? externalLink(lecture.video.url, "Open video") : el("span", "lh-lecture-notes-muted", "No video link"));
    if (statusControl) statusControl.update({ value: lecture.status });
    else statusControl = ui.mountSegmentedControl(status, { label: "Lecture status", value: lecture.status,
      options: STATUSES.map(value => ({ value, label: STATUS_LABELS[value] })), onChange: setStatus }, { signal });
    const options = [{ value: "notes", label: "My notes" }, { value: "imports", label: lecture.imports.length ? `Imported (${lecture.imports.length})` : "Imported" },
      { value: "transcript", label: "Transcript" }];
    if (tabControl) tabControl.update({ options });
    else tabControl = ui.mountSegmentedControl(tabs, { label: "Lecture documents", value: pane, options, onChange(value) {
      pane = value as Pane;
      tabControl?.update({ value });
      const latest = current();
      if (latest) showPane(latest);
    } }, { signal });
    showPane(lecture);
    imports.update(lecture.imports);
  }, signal);
}
