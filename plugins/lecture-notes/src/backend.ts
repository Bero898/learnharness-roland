import { createHash, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import path from "node:path";
import type { PluginBackendContext, PluginWriteScope } from "learnharness-plugin-api";
import {
  courseInput, emptyLibrary, lectureInput, MAX_DOCUMENT_BYTES, parseLibrary, requireId,
  type Course, type ImportedDocument, type Lecture, type Library,
} from "./model.ts";
import type { NoteSnapshot, SaveResult } from "./storage.ts";

const INDEX = "courses.json";
const notesFile = (lectureId: string) => `lectures/${lectureId}/notes.md`;
const importFile = (lectureId: string, importId: string) => `lectures/${lectureId}/imported/${importId}.md`;
const revisionOf = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function fields(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Expected an object.");
  return input as Record<string, unknown>;
}
function markdown(value: unknown, what: string): string {
  if (typeof value !== "string" || /[\uD800-\uDFFF]/u.test(value)) throw new Error(`Expected ${what}.`);
  if (Buffer.byteLength(value) > MAX_DOCUMENT_BYTES) throw new Error(`${what[0]!.toUpperCase()}${what.slice(1)} can be at most 2 MiB.`);
  return value;
}

type Context = Pick<PluginBackendContext, "dataDirectory" | "storage" | "handle"> & { events: Pick<PluginBackendContext["events"], "emit"> };

export function activate(ctx: Context): void {
  const load = (files: PluginWriteScope): Library => {
    const text = files.readText(INDEX);
    return text === undefined ? emptyLibrary() : parseLibrary(text);
  };
  const lectureIn = (library: Library, id: string): Lecture => {
    const lecture = library.lectures.find(item => item.id === id);
    if (!lecture) throw new Error("This lecture no longer exists.");
    return lecture;
  };
  /** Change the index in the plugin's one ordered file scope, then tell every window. */
  async function change(update: (library: Library, files: PluginWriteScope, now: string) => (() => void) | void): Promise<Library> {
    const library = await ctx.storage.withWriteScope(files => {
      const next = load(files);
      const afterwards = update(next, files, new Date().toISOString());
      files.replaceText(INDEX, `${JSON.stringify(next, null, 2)}\n`);
      // Files go last. If this is interrupted, a leftover file is harmless,
      // and the index never points at one that is gone.
      afterwards?.();
      return next;
    });
    ctx.events.emit("library-changed", null);
    return library;
  }
  const remove = (relative: string) => rmSync(path.join(ctx.dataDirectory, relative), { recursive: true, force: true });

  ctx.handle("get-library", () => ctx.storage.withWriteScope(load));

  ctx.handle("save-course", input => {
    const { id, ...values } = courseInput(input);
    return change((library, _files, now) => {
      if (id === undefined) { library.courses.push({ id: randomUUID(), ...values, createdAt: now, updatedAt: now }); return; }
      const course = library.courses.find(item => item.id === id);
      if (!course) throw new Error("This course no longer exists.");
      for (const key of ["provider", "url"] as const) delete course[key];
      Object.assign(course, values satisfies Partial<Course>, { updatedAt: now });
    });
  });

  // The course's lectures stay, outside any course.
  ctx.handle("delete-course", input => {
    const id = requireId(fields(input).id, "course");
    return change((library, _files, now) => {
      library.courses = library.courses.filter(course => course.id !== id);
      for (const lecture of library.lectures) if (lecture.courseId === id) { delete lecture.courseId; lecture.updatedAt = now; }
    });
  });

  ctx.handle("save-lecture", input => {
    const { id, videoUrl, ...rest } = lectureInput(input);
    const values = { ...rest, ...(videoUrl ? { video: { url: videoUrl } } : {}) };
    return change((library, _files, now) => {
      if (values.courseId !== undefined && !library.courses.some(course => course.id === values.courseId)) throw new Error("This course no longer exists.");
      if (id === undefined) { library.lectures.push({ id: randomUUID(), ...values, imports: [], createdAt: now, updatedAt: now }); return; }
      const lecture = lectureIn(library, id);
      for (const key of ["courseId", "number", "video"] as const) delete lecture[key];
      Object.assign(lecture, values satisfies Partial<Lecture>, { updatedAt: now });
    });
  });

  ctx.handle("delete-lecture", input => {
    const id = requireId(fields(input).id, "lecture");
    return change(library => {
      library.lectures = library.lectures.filter(lecture => lecture.id !== id);
      return () => remove(`lectures/${id}`);
    });
  });

  ctx.handle("read-notes", input => {
    const id = requireId(fields(input).lectureId, "lecture");
    return ctx.storage.withWriteScope((files): NoteSnapshot => {
      lectureIn(load(files), id);
      const text = files.readText(notesFile(id));
      return text === undefined ? { text: "", revision: null } : { text, revision: revisionOf(text) };
    });
  });

  ctx.handle("save-notes", input => {
    const { lectureId, text: value, expected } = fields(input);
    const id = requireId(lectureId, "lecture");
    const text = markdown(value, "notes");
    if (expected !== null && (typeof expected !== "string" || !/^[a-f0-9]{64}$/.test(expected))) throw new Error("Expected a valid notes revision.");
    return ctx.storage.withWriteScope((files): SaveResult => {
      lectureIn(load(files), id);
      const prior = files.readText(notesFile(id));
      const revision = revisionOf(text);
      const priorRevision = prior === undefined ? null : revisionOf(prior);
      // An identical retry (such as a lost reply) needs no second write.
      if (priorRevision === revision) return { status: "saved", revision };
      if (priorRevision !== expected) return { status: "conflict" };
      if (priorRevision === null && text === "") return { status: "saved", revision: null };
      files.replaceText(notesFile(id), text);
      return { status: "saved", revision };
    });
  });

  ctx.handle("add-import", input => {
    const { lectureId, name, markdown: value, notices } = fields(input);
    const id = requireId(lectureId, "lecture");
    const text = markdown(value, "imported text");
    const label = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    if (!label) throw new Error("Expected the imported file's name.");
    if (!Array.isArray(notices) || notices.length > 20 || !notices.every(notice => typeof notice === "string" && notice.length <= 1000)) throw new Error("Expected conversion notices.");
    return change((library, files, now) => {
      const lecture = lectureIn(library, id);
      const entry: ImportedDocument = { id: randomUUID(), name: label, importedAt: now, notices: [...notices] };
      files.replaceText(importFile(id, entry.id), text);
      lecture.imports.push(entry);
      lecture.updatedAt = now;
    });
  });

  ctx.handle("read-import", input => {
    const { lectureId, importId } = fields(input);
    const id = requireId(lectureId, "lecture"), document = requireId(importId, "document");
    return ctx.storage.withWriteScope(files => {
      const known = lectureIn(load(files), id).imports.some(entry => entry.id === document);
      const text = known ? files.readText(importFile(id, document)) : undefined;
      if (text === undefined) throw new Error("This imported document no longer exists.");
      return { text };
    });
  });

  ctx.handle("delete-import", input => {
    const { lectureId, importId } = fields(input);
    const id = requireId(lectureId, "lecture"), document = requireId(importId, "document");
    return change((library, _files, now) => {
      const lecture = lectureIn(library, id);
      lecture.imports = lecture.imports.filter(entry => entry.id !== document);
      lecture.updatedAt = now;
      return () => remove(importFile(id, document));
    });
  });
}
