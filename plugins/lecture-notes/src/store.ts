import type { CourseInput, LectureInput, Library, TranscriptSource } from "./model.ts";
import type { Cue } from "./transcripts.ts";
import { message } from "./ui.ts";

type Call = <T>(operation: string, input?: unknown) => Promise<T>;
export interface LibraryState { readonly library: Library | null; readonly error: string | null }

/** This window's copy of the index. The backend owns the records. */
export function createStore(call: Call, signal: AbortSignal) {
  let state: LibraryState = { library: null, error: null };
  let changes = 0;
  let refreshing: Promise<void> | null = null;
  const observers = new Set<(state: LibraryState) => void>();
  function publish(next: LibraryState) {
    if (signal.aborted) return;
    // A window also hears about its own changes. Redrawing the same records would
    // close an open menu, so skip it.
    if (state.library && next.error === state.error && JSON.stringify(next.library) === JSON.stringify(state.library)) return;
    state = next;
    for (const observer of [...observers]) observer(state);
  }
  function refresh(): Promise<void> {
    return refreshing ??= (async () => {
      let seen;
      do {
        seen = changes;
        try {
          const library = await call<Library>("get-library");
          if (seen === changes) publish({ library, error: null });
        } catch (error) { if (seen === changes) publish({ ...state, error: message(error) }); }
      } while (seen !== changes && !signal.aborted);
    })().finally(() => { refreshing = null; });
  }
  async function change(operation: string, input: unknown): Promise<void> {
    const library = await call<Library>(operation, input);
    changes++; // A read that started earlier is now out of date.
    publish({ library, error: null });
  }
  return {
    get library() { return state.library; },
    /** Something changed in another window. */
    changed() { changes++; if (observers.size) void refresh(); },
    refresh,
    observe(observer: (state: LibraryState) => void, scope: AbortSignal) {
      if (scope.aborted) return;
      observers.add(observer);
      scope.addEventListener("abort", () => observers.delete(observer), { once: true });
      observer(state);
      void refresh();
    },
    saveCourse: (input: CourseInput) => change("save-course", input),
    deleteCourse: (id: string) => change("delete-course", { id }),
    saveLecture: (input: LectureInput) => change("save-lecture", input),
    deleteLecture: (id: string) => change("delete-lecture", { id }),
    addImport: (lectureId: string, document: { name: string; markdown: string; notices: string[] }) => change("add-import", { lectureId, ...document }),
    deleteImport: (lectureId: string, importId: string) => change("delete-import", { lectureId, importId }),
    readImport: (lectureId: string, importId: string) => call<{ text: string }>("read-import", { lectureId, importId }),
    setTranscript: (lectureId: string, transcript: { text: string; name?: string; pdf: boolean; notices: string[] } & TranscriptSource) => change("set-transcript", { lectureId, ...transcript }),
    saveTranscriptSource: (lectureId: string, source: TranscriptSource) => change("save-transcript-source", { lectureId, ...source }),
    deleteTranscript: (lectureId: string) => change("delete-transcript", { lectureId }),
    readTranscript: (lectureId: string) => call<{ cues: Cue[] }>("read-transcript", { lectureId }),
    saveDescription: (lectureId: string, description: string) => change("save-description", { lectureId, description }),
  };
}
export type Store = ReturnType<typeof createStore>;
