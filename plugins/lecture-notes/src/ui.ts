import type { PluginButtonProps, PluginUi } from "learnharness-plugin-api";

export const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A web link that opens beside the app, never inside it. */
export function externalLink(href: string, text: string): HTMLAnchorElement {
  const link = el("a", "lh-lecture-notes-link", text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

/** Each host button gets its own slot, so that it can sit in a row of others. */
export function button(ui: PluginUi, parent: HTMLElement, props: PluginButtonProps, signal: AbortSignal) {
  const slot = el("span", "lh-lecture-notes-button");
  parent.append(slot);
  return ui.mountButton(slot, { variant: "outline", size: "sm", ...props }, { signal });
}

type Submit = () => Promise<unknown>;
export interface Form {
  body: HTMLElement;
  signal: AbortSignal;
  field(label: string, mount: (slot: HTMLElement) => { focus(): void }): { focus(): void };
}

/** A small modal with labelled fields. It stays open, with the reason, if saving fails. */
export function openForm(ui: PluginUi, signal: AbortSignal, options: {
  title: string; submitLabel: string; destructive?: boolean; build(form: Form): Submit;
}): void {
  const dialog = ui.openDialog({ title: options.title, content(container, childSignal) {
    const body = el("div", "lh-lecture-notes-dialog");
    const error = el("p", "lh-lecture-notes-problem");
    error.setAttribute("role", "alert");
    const actions = el("div", "lh-lecture-notes-row");
    body.append(el("h2", undefined, options.title));
    container.append(body);
    const submit = options.build({ body, signal: childSignal, field(label, mount) {
      const field = el("div", "lh-lecture-notes-field"), slot = el("div");
      const name = el("span", "lh-lecture-notes-label", label);
      name.setAttribute("aria-hidden", "true"); // The host control carries the same accessible name.
      field.append(name, slot);
      body.append(field);
      return mount(slot);
    } });
    body.append(error, actions);
    let busy = false;
    const run = async () => {
      if (busy || childSignal.aborted) return;
      busy = true;
      confirm.update({ disabled: true });
      error.textContent = "";
      try { await submit(); if (!childSignal.aborted) dialog.dispose(); }
      catch (cause) { if (!childSignal.aborted) error.textContent = message(cause); }
      finally { busy = false; if (!childSignal.aborted) confirm.update({ disabled: false }); }
    };
    const confirm = button(ui, actions, { label: options.submitLabel, variant: options.destructive ? "destructive" : "default", onClick: run }, childSignal);
    button(ui, actions, { label: "Cancel", variant: "ghost", onClick: () => dialog.dispose() }, childSignal);
    body.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
      event.preventDefault();
      void run();
    }, { signal: childSignal });
    return () => body.remove();
  } }, { signal });
}

/** Ask before something that can't be undone. */
export function confirmDelete(ui: PluginUi, signal: AbortSignal, title: string, text: string, submitLabel: string, submit: Submit): void {
  openForm(ui, signal, { title, submitLabel, destructive: true, build({ body }) {
    body.append(el("p", undefined, text));
    return submit;
  } });
}
