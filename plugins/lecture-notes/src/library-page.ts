import type { PluginMenuItem, PluginTreeRow, PluginWidgetHandle, PluginTreeProps } from "learnharness-plugin-api";
import { count, deleteCourse, deleteLecture, editCourse, editLecture, STATUS_LABELS, type App } from "./app.ts";
import { sortCourses, sortLectures, type Course, type Lecture, type Library } from "./model.ts";
import { button, el, externalLink } from "./ui.ts";

const more = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';

/** Every course with its lectures, then the lectures outside any course. */
export function mountLibraryPage(container: HTMLElement, app: App, signal: AbortSignal): void {
  const { ui, store } = app;
  const root = el("div", "lh-lecture-notes lh-lecture-notes-library");
  const toolbar = el("div", "lh-lecture-notes-row");
  const problem = el("p", "lh-lecture-notes-problem");
  problem.setAttribute("role", "alert");
  const empty = el("p", "lh-lecture-notes-muted");
  const list = el("div", "lh-lecture-notes-list");
  root.append(toolbar, problem, empty, list);
  container.append(root);
  signal.addEventListener("abort", () => root.remove(), { once: true });
  const newLecture = button(ui, toolbar, { label: "New lecture", variant: "default", disabled: true, onClick: () => editLecture(app, signal) }, signal);
  const newCourse = button(ui, toolbar, { label: "New course", disabled: true, onClick: () => editCourse(app, signal) }, signal);

  const menu = (slot: HTMLElement, name: string, items: PluginMenuItem[], scope: AbortSignal) => {
    const anchor = el("span", "lh-lecture-notes-button");
    slot.append(anchor);
    ui.mountButton(anchor, { label: `More for ${name}`, icon: more, iconOnly: true, variant: "ghost", size: "icon-xs",
      onClick: () => { ui.openMenu(anchor, { items, label: name }, { signal: scope }); } }, { signal: scope });
  };
  const lectureRow = (lecture: Lecture): PluginTreeRow => ({
    key: lecture.id,
    content(slot, scope) {
      const row = el("div", "lh-lecture-notes-entry");
      const open = el("button", "lh-lecture-notes-open", `${lecture.courseId && lecture.number !== undefined ? `${lecture.number}. ` : ""}${lecture.title}`);
      open.type = "button";
      open.addEventListener("click", () => app.open(lecture.id), { signal: scope });
      row.append(open);
      menu(row, lecture.title, [
        { key: "edit", label: "Edit", onSelect: () => editLecture(app, signal, lecture) },
        { key: "delete", label: "Delete", onSelect: () => deleteLecture(app, signal, lecture) },
      ], scope);
      slot.append(row);
      return () => row.remove();
    },
    cells: { status: STATUS_LABELS[lecture.status] },
  });
  const courseRow = (course: Course, lectures: Lecture[]): PluginTreeRow => ({
    key: course.id,
    content(slot, scope) {
      const row = el("div", "lh-lecture-notes-entry");
      row.append(el("span", "lh-lecture-notes-course", course.title));
      if (course.url) row.append(externalLink(course.url, course.provider ?? "Course page"));
      else if (course.provider) row.append(el("span", "lh-lecture-notes-muted", course.provider));
      menu(row, course.title, [
        { key: "add", label: "Add lecture", onSelect: () => editLecture(app, signal, undefined, course.id) },
        { key: "edit", label: "Edit", onSelect: () => editCourse(app, signal, course) },
        { key: "delete", label: "Delete", onSelect: () => deleteCourse(app, signal, course) },
      ], scope);
      slot.append(row);
      return () => row.remove();
    },
    cells: { status: lectures.length ? `${lectures.filter(lecture => lecture.status === "watched").length} of ${lectures.length} watched` : count(0, "lecture") },
    children: lectures.map(lectureRow),
    ...(lectures.length ? { disclosure: { label: `Show lectures in ${course.title}`, expanded: !app.folded.has(course.id), onChange(expanded: boolean) {
      if (expanded) app.folded.delete(course.id); else app.folded.add(course.id);
      if (store.library) render(store.library);
    } } } : {}),
  });
  const rows = (library: Library) => [
    ...sortCourses(library.courses).map(course => courseRow(course, sortLectures(library.lectures.filter(lecture => lecture.courseId === course.id)))),
    ...sortLectures(library.lectures.filter(lecture => !library.courses.some(course => course.id === lecture.courseId))).map(lectureRow),
  ];
  let tree: PluginWidgetHandle<PluginTreeProps> | undefined;
  function render(library: Library) {
    const filled = library.courses.length + library.lectures.length > 0;
    empty.textContent = filled ? "" : "No lectures yet. Create one to take notes on it, or create a course first to group its lectures.";
    list.hidden = !filled;
    const props = { label: "Courses and lectures", rows: rows(library), columns: [{ key: "status", header: "Status", width: 120 }], header: "Lecture" };
    if (tree) tree.update(props);
    else if (filled) tree = ui.mountTree(list, props, { signal });
  }
  store.observe(({ library, error }) => {
    problem.textContent = error ?? "";
    newLecture.update({ disabled: !library });
    newCourse.update({ disabled: !library });
    if (library) render(library);
    else empty.textContent = error ? "" : "Loading…";
  }, signal);
}
