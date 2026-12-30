import type { PluginFrontendContext } from "learnharness-plugin-api";
import type { createDocuments } from "./documents.ts";
import { sortCourses, type Course, type Lecture, type LectureStatus } from "./model.ts";
import type { Store } from "./store.ts";
import { confirmDelete, openForm } from "./ui.ts";

export interface App {
  readonly ui: PluginFrontendContext["ui"];
  readonly toMarkdown: PluginFrontendContext["documents"]["toMarkdown"];
  readonly store: Store;
  readonly notes: ReturnType<typeof createDocuments>;
  /** Courses folded in the list, for as long as this window is open. */
  readonly folded: Set<string>;
  open(lectureId: string | null): void;
}

export const STATUS_LABELS: Record<LectureStatus, string> = { planned: "Planned", watching: "Watching", watched: "Watched" };
export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export function editCourse(app: App, signal: AbortSignal, course?: Course): void {
  const draft = { title: course?.title ?? "", provider: course?.provider ?? "", url: course?.url ?? "" };
  openForm(app.ui, signal, { title: course ? "Edit course" : "New course", submitLabel: course ? "Save" : "Create course", build(form) {
    const text = (label: string, key: keyof typeof draft, placeholder: string) => form.field(label, slot => {
      const input = app.ui.mountInput(slot, { label, value: draft[key], placeholder, onChange(value) { draft[key] = value; input.update({ value }); } }, { signal: form.signal });
      return input;
    });
    const first = text("Title", "title", "Linear Algebra");
    text("Provider (optional)", "provider", "MIT OCW");
    text("Course page (optional)", "url", "https://");
    first.focus();
    return () => app.store.saveCourse({ ...(course ? { id: course.id } : {}), ...draft });
  } });
}

export function editLecture(app: App, signal: AbortSignal, lecture?: Lecture, courseId?: string): void {
  const library = app.store.library;
  if (!library) return;
  const next = 1 + Math.max(0, ...library.lectures.filter(item => item.courseId === courseId).map(item => item.number ?? 0));
  const draft = {
    title: lecture?.title ?? "",
    courseId: lecture ? lecture.courseId ?? "" : courseId ?? "",
    number: lecture ? String(lecture.number ?? "") : courseId ? String(next) : "",
    videoUrl: lecture?.video?.url ?? "",
  };
  openForm(app.ui, signal, { title: lecture ? "Edit lecture" : "New lecture", submitLabel: lecture ? "Save" : "Create lecture", build(form) {
    const options = { signal: form.signal };
    const text = (label: string, key: "title" | "number" | "videoUrl", placeholder: string, extra = {}) => form.field(label, slot => {
      const input = app.ui.mountInput(slot, { label, value: draft[key], placeholder, ...extra, onChange(value) { draft[key] = value; input.update({ value }); } }, options);
      return input;
    });
    const first = text("Title", "title", "The geometry of linear equations");
    form.field("Course", slot => {
      const select = app.ui.mountSelect(slot, { label: "Course", value: draft.courseId,
        options: [{ value: "", label: "No course" }, ...sortCourses(library.courses).map(course => ({ value: course.id, label: course.title }))],
        onChange(value) { draft.courseId = value; select.update({ value }); } }, options);
      return select;
    });
    text("Number in the course (optional)", "number", "", { type: "number", min: 0, step: 1 });
    text("Video link (optional)", "videoUrl", "https://www.youtube.com/watch?v=…");
    first.focus();
    return () => app.store.saveLecture({
      ...(lecture ? { id: lecture.id } : {}), title: draft.title, videoUrl: draft.videoUrl, status: lecture?.status ?? "planned",
      ...(draft.courseId ? { courseId: draft.courseId } : {}), ...(draft.number.trim() ? { number: Number(draft.number) } : {}),
    });
  } });
}

export function deleteLecture(app: App, signal: AbortSignal, lecture: Lecture): void {
  const parts = [`“${lecture.title}”`, "your notes for it", ...(lecture.imports.length ? [count(lecture.imports.length, "imported document")] : []), ...(lecture.transcript ? ["its transcript"] : [])];
  confirmDelete(app.ui, signal, "Delete lecture?", `This permanently deletes ${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}. It can't be undone.`, "Delete lecture", async () => {
    await app.store.deleteLecture(lecture.id);
    app.notes.discard(lecture.id);
  });
}

export function deleteCourse(app: App, signal: AbortSignal, course: Course): void {
  const lectures = app.store.library?.lectures.filter(lecture => lecture.courseId === course.id).length ?? 0;
  confirmDelete(app.ui, signal, "Delete course?", `This deletes the course “${course.title}”.${lectures ? ` Its ${count(lectures, "lecture")} and all notes stay, without a course.` : ""}`,
    "Delete course", () => app.store.deleteCourse(course.id));
}
