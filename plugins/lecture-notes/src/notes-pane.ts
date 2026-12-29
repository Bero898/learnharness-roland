import type { PluginButtonProps, PluginUi, PluginWidgetHandle } from "learnharness-plugin-api";
import type { DocumentState, NoteDocument } from "./documents.ts";
import { mountEditor, type TimeLink } from "./editor.ts";

function draftDialog(ui: PluginUi, note: NoteDocument, draft: string, signal: AbortSignal, load: boolean) {
  const title = load ? "Load saved note?" : "Copy unsaved draft";
  const dialog = ui.openDialog({ title, content(container, childSignal) {
    const doc = container.ownerDocument;
    const body = doc.createElement("div"); body.className = "lh-lecture-notes-recovery";
    const heading = doc.createElement("h2"); heading.textContent = title;
    const description = doc.createElement("p");
    description.textContent = load ? "Copy anything you want to keep. Loading the saved note replaces only this unsaved draft; it does not write to the file."
      : "Clipboard access was unavailable. Select and copy the draft below.";
    const source = doc.createElement("textarea"); source.readOnly = true; source.value = draft;
    source.setAttribute("aria-label", "Unsaved Markdown draft");
    body.append(heading, description, source);
    if (load) ui.mountButton(body, { label: "Replace draft with saved note", variant: "destructive", onClick() {
      dialog.dispose();
      return note.loadSaved(draft);
    } }, { signal: childSignal });
    container.append(body);
    return () => body.remove();
  } }, { signal });
}

/** The editor for one lecture's notes, with its save errors. */
export function mountNotes(container: HTMLElement, ui: PluginUi, note: NoteDocument, timeLink: TimeLink, signal: AbortSignal): void {
  if (signal.aborted) return;
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.className = "lh-lecture-notes-note";
  const surface = doc.createElement("div");
  surface.className = "lh-lecture-notes-editor";
  const status = doc.createElement("div");
  status.className = "lh-lecture-notes-error";
  status.hidden = true;
  const feedback = doc.createElement("p");
  feedback.setAttribute("role", "status");
  const controls = doc.createElement("div");
  status.append(feedback, controls);
  root.append(status, surface);
  container.append(root);
  let editor: ReturnType<typeof mountEditor> | undefined;
  controls.className = "lh-lecture-notes-controls";
  const buttons = new Map<string, PluginWidgetHandle<PluginButtonProps>>();
  let reset = 0;
  let disposed = false;
  let copied: string | null = null;
  let current: DocumentState;
  const button = (label: string, disabled: boolean, onClick: PluginButtonProps["onClick"]) => {
    const existing = buttons.get(label);
    if (existing) existing.update({ disabled, onClick });
    else buttons.set(label, ui.mountButton(controls, { label, disabled, onClick, variant: "outline", size: "sm" }, { signal }));
  };
  const update = (state: DocumentState) => {
    if (signal.aborted || disposed) return;
    current = state;
    if (reset !== state.reset) { editor?.dispose(); editor = undefined; reset = state.reset; }
    if (state.text !== null) {
      if (editor) editor.update(state.text);
      else editor = mountEditor(surface, ui, state.text, signal, text => note.edit(text), timeLink);
    }
    const error = state.error;
    const conflict = error?.kind === "conflict";
    const notice = conflict ? (copied !== null && copied === state.text ? `Draft copied. ${error.message}` : error.message)
      : error ? `${error.kind === "read" ? "Could not open notes." : "Could not save notes."} ${error.message}` : "";
    status.hidden = !error;
    if (feedback.textContent !== notice) feedback.textContent = notice;
    const retry = error?.kind === "read" ? "Retry load" : "Retry save";
    const labels = conflict ? ["Copy draft", "Load saved note"] : error ? [retry] : [];
    for (const [label, handle] of buttons) if (!labels.includes(label)) { handle.dispose(); buttons.delete(label); }
    if (conflict && state.text !== null) {
      const draft = state.text;
      button("Copy draft", state.reloading, async () => {
        try {
          const clipboard = doc.defaultView?.navigator.clipboard;
          if (!clipboard) throw new Error("Clipboard unavailable");
          await clipboard.writeText(draft);
          if (!signal.aborted) { copied = draft; update(current); }
        } catch { if (!signal.aborted) draftDialog(ui, note, draft, signal, false); }
      });
      button("Load saved note", state.reloading, () => draftDialog(ui, note, draft, signal, true));
    } else if (error) button(retry, state.saving, () => note.flush().catch(() => { /* Inline feedback reports the failure. */ }));
  };
  const off = note.observe(update);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener("abort", dispose);
    editor?.dispose();
    for (const button of buttons.values()) button.dispose();
    root.remove();
    off();
  };
  signal.addEventListener("abort", dispose, { once: true });
}
