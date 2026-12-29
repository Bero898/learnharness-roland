import type { App } from "./app.ts";
import type { ImportedDocument } from "./model.ts";
import { button, confirmDelete, el, message } from "./ui.ts";

/** Anything else would only fail in the converter, with a less clear reason. */
const READABLE = /\.(?:md|markdown|txt|pdf)$/i;
const ACCEPT = ".md,.markdown,.txt,.pdf,text/markdown,text/plain,application/pdf";
const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** Imported documents stay separate and read-only, so an import never changes
 * what the learner wrote. Files keep importing if the learner leaves the page. */
export function mountImports(app: App, lectureId: string) {
  const { ui, store } = app;
  let entries: readonly ImportedDocument[] = [];
  let progress = "";
  let problems: string[] = [];
  const open = new Set<string>();
  let render: (() => void) | undefined;

  async function importFiles(files: File[]) {
    if (progress || !files.length) return;
    problems = [];
    for (const file of files) {
      progress = `Importing ${file.name}…`;
      render?.();
      try {
        if (!READABLE.test(file.name)) throw new Error("Only Markdown, text and PDF files can be imported.");
        const converted = await app.toMarkdown(file);
        await store.addImport(lectureId, { name: file.name, markdown: converted.markdown, notices: converted.notices });
      } catch (error) { problems.push(`${file.name}: ${message(error)}`); }
    }
    progress = "";
    render?.();
  }

  function show(container: HTMLElement, signal: AbortSignal): void {
    const root = el("div", "lh-lecture-notes-imports");
    const row = el("div", "lh-lecture-notes-row");
    const picker = el("input");
    picker.type = "file";
    picker.multiple = true;
    picker.accept = ACCEPT;
    picker.hidden = true;
    picker.setAttribute("aria-label", "Documents to import");
    const state = el("p", "lh-lecture-notes-muted");
    state.setAttribute("role", "status");
    const problem = el("p", "lh-lecture-notes-problem");
    problem.setAttribute("role", "alert");
    const list = el("div", "lh-lecture-notes-documents");
    const add = button(ui, row, { label: "Import document", onClick: () => picker.click() }, signal);
    row.append(picker, state);
    root.append(row, problem, list);
    container.append(root);
    picker.addEventListener("change", () => {
      const files = [...picker.files ?? []];
      picker.value = "";
      void importFiles(files);
    }, { signal });

    const items = new Map<string, { root: HTMLElement; scope: AbortController }>();
    function addItem(entry: ImportedDocument) {
      const scope = new AbortController(), item = el("section", "lh-lecture-notes-document");
      items.set(entry.id, { root: item, scope });
      list.append(item);
      const disclosure = ui.mountDisclosure(item, {
        label: entry.name, expanded: open.has(entry.id),
        onChange(expanded) {
          if (expanded) open.add(entry.id); else open.delete(entry.id);
          disclosure.update({ expanded });
        },
        content(body, bodySignal) {
          const head = el("div", "lh-lecture-notes-row"), text = el("div", undefined, "Loading…");
          body.classList.add("lh-lecture-notes-import");
          head.append(el("span", "lh-lecture-notes-muted", `Imported ${when.format(new Date(entry.importedAt))}`));
          button(ui, head, { label: "Remove", onClick: () => confirmDelete(ui, signal, "Remove imported document?",
            `This permanently removes “${entry.name}” from this lecture. Your own notes don't change.`, "Remove document", () => store.deleteImport(lectureId, entry.id)) }, bodySignal);
          body.append(head);
          for (const notice of entry.notices) body.append(el("p", "lh-lecture-notes-muted", notice));
          body.append(text);
          store.readImport(lectureId, entry.id).then(document => {
            if (bodySignal.aborted) return;
            text.replaceChildren();
            ui.mountMarkdown(text, { text: document.text }, { signal: bodySignal });
          }, error => { if (!bodySignal.aborted) text.textContent = message(error); });
        },
      }, { signal: scope.signal });
    }
    const draw = () => {
      add.update({ disabled: !!progress });
      state.textContent = progress || (entries.length ? "" : "Notes you made elsewhere can be imported as Markdown, text or PDF. Each one stays a separate document.");
      problem.textContent = problems.join("\n");
      for (const [id, item] of items) if (!entries.some(entry => entry.id === id)) { item.scope.abort(); item.root.remove(); items.delete(id); }
      for (const entry of entries) if (!items.has(entry.id)) addItem(entry);
    };
    render = draw;
    draw();
    signal.addEventListener("abort", () => {
      if (render === draw) render = undefined;
      for (const item of items.values()) item.scope.abort();
      root.remove();
    }, { once: true });
  }
  return { show, update(next: readonly ImportedDocument[]) { entries = next; render?.(); } };
}
