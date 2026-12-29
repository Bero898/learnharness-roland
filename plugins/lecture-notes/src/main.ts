import type { PluginFrontendContext } from "learnharness-plugin-api";
import type { App } from "./app.ts";
import { createDocuments } from "./documents.ts";
import { mountLecturePage } from "./lecture-page.ts";
import { mountLibraryPage } from "./library-page.ts";
import type { NoteSnapshot, SaveResult } from "./storage.ts";
import { createStore } from "./store.ts";

// Lucide presentation (ISC; see THIRD-PARTY.md), matching the manifest icon.
const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/></svg>';

export function activate(ctx: PluginFrontendContext): void {
  const store = createStore((operation, input) => ctx.call(operation, input), ctx.signal);
  const beforeUnload = (event: BeforeUnloadEvent) => {
    notes.flushPending();
    event.preventDefault();
    event.returnValue = true;
  };
  const notes = createDocuments({
    read: lectureId => ctx.call<NoteSnapshot>("read-notes", { lectureId }),
    save: (lectureId, text, expected) => ctx.call<SaveResult>("save-notes", { lectureId, text, expected }),
  }, ctx.signal, undefined, dirty => {
    if (dirty) window.addEventListener("beforeunload", beforeUnload);
    else window.removeEventListener("beforeunload", beforeUnload);
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") notes.flushPending(); }, { signal: ctx.signal });
  window.addEventListener("pagehide", notes.flushPending, { signal: ctx.signal });
  ctx.cleanup(() => window.removeEventListener("beforeunload", beforeUnload));
  ctx.onNotification(event => { if (event.topic === "library-changed") store.changed(); });
  ctx.onResync(() => store.changed());

  // The open lecture survives a visit to another page in this window.
  let openLecture: string | null = null;
  const folded = new Set<string>();
  ctx.registerView({ id: "lectures", name: "Lecture Notes", mount(container, signal) {
    let page: AbortController | undefined;
    const show = () => {
      page?.abort();
      if (signal.aborted) return;
      page = new AbortController();
      if (openLecture) mountLecturePage(container, app, openLecture, page.signal);
      else mountLibraryPage(container, app, page.signal);
    };
    const app: App = { ui: ctx.ui, toMarkdown: ctx.documents.toMarkdown, store, notes, folded, open(lectureId) { openLecture = lectureId; show(); } };
    show();
    return () => page?.abort();
  } });
  ctx.registerAction({ id: "open", name: "Lecture Notes", icon, run: () => ctx.app.openView("lectures") });
  ctx.placeAction({ id: "open-sidebar", actionId: "open", location: "sidebar" });
}
