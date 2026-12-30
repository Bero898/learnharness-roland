import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { createPluginStorage } from "../../../src/store/plugin-storage.ts";
import { activate } from "../src/backend.ts";
import type { Library } from "../src/model.ts";
import type { NoteSnapshot, SaveResult } from "../src/storage.ts";

/** The real host storage, so its path and ordering rules apply here too. */
async function backend(t: TestContext) {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), "lecture-notes-"));
  t.after(() => rm(dataDirectory, { force: true, recursive: true }));
  const handlers = new Map<string, (input: unknown) => unknown>();
  const events: string[] = [];
  const storage = createPluginStorage({ resolveRoot: () => dataDirectory, signal: new AbortController().signal, requireActive() {} });
  activate({ dataDirectory, storage, events: { emit: topic => { events.push(topic); } }, handle(name, handler) {
    handlers.set(name, handler);
    return () => { handlers.delete(name); };
  } });
  const call = async <T>(operation: string, input?: unknown) => await handlers.get(operation)!(input) as T;
  return { dataDirectory, events, call,
    change: (operation: string, input: unknown) => call<Library>(operation, input),
    index: async () => JSON.parse(await readFile(path.join(dataDirectory, "courses.json"), "utf8")) as Library };
}
const lecture = (title: string, extra = {}) => ({ title, status: "planned", ...extra });

test("reading creates no files, and courses and lectures are created, edited and cleared", async t => {
  const { call, change, index, dataDirectory, events } = await backend(t);
  assert.deepEqual(await call("get-library"), { version: 1, courses: [], lectures: [] });
  assert.deepEqual(await readdir(dataDirectory), []);
  let library = await change("save-course", { title: "  Linear   Algebra ", provider: "MIT OCW", url: "https://ocw.mit.edu/18-06" });
  const course = library.courses[0]!;
  assert.deepEqual([course.title, course.provider, course.url], ["Linear Algebra", "MIT OCW", "https://ocw.mit.edu/18-06"]);
  library = await change("save-lecture", lecture("Elimination", { courseId: course.id, number: 2, videoUrl: "https://youtu.be/QVKj3LADCnA" }));
  const first = library.lectures[0]!;
  assert.deepEqual({ ...first, id: "", createdAt: "", updatedAt: "" }, { id: "", title: "Elimination", courseId: course.id, number: 2,
    video: { url: "https://youtu.be/QVKj3LADCnA" }, status: "planned", imports: [], createdAt: "", updatedAt: "" });
  library = await change("save-lecture", { id: first.id, ...lecture("Elimination", { status: "watched" }) });
  assert.equal(library.lectures.length, 1);
  assert.deepEqual([library.lectures[0]!.status, library.lectures[0]!.courseId, library.lectures[0]!.number, library.lectures[0]!.video], ["watched", undefined, undefined, undefined]);
  library = await change("save-course", { id: course.id, title: "18.06", provider: " ", url: "" });
  assert.deepEqual([library.courses[0]!.title, library.courses[0]!.provider, library.courses[0]!.url, library.courses[0]!.createdAt], ["18.06", undefined, undefined, course.createdAt]);
  assert.deepEqual(await index(), library);
  assert.deepEqual(new Set(events), new Set(["library-changed"]));
});

test("refuses unusable input without changing anything", async t => {
  const { change, call, dataDirectory } = await backend(t);
  const id = "00000000-0000-4000-8000-000000000000";
  for (const [operation, input, reason] of [
    ["save-course", { title: "  " }, /course title/], ["save-course", { title: "A", url: "javascript:alert(1)" }, /full web link/],
    ["save-course", { id, title: "A" }, /no longer exists/], ["save-lecture", lecture(""), /lecture title/],
    ["save-lecture", lecture("A", { videoUrl: "youtube.com/watch" }), /full web link/], ["save-lecture", lecture("A", { number: 1.5 }), /whole number/],
    ["save-lecture", { title: "A", status: "done" }, /planned, watching or watched/], ["save-lecture", lecture("A", { courseId: id }), /course no longer exists/],
    ["delete-lecture", { id: "../../etc" }, /valid lecture ID/], ["save-notes", { lectureId: id, text: "x", expected: null }, /lecture no longer exists/],
    ["add-import", { lectureId: id, name: "a.md", markdown: "x", notices: [] }, /lecture no longer exists/],
  ] as const) await assert.rejects(async () => change(operation, input), reason, operation);
  await assert.rejects(async () => call("save-notes", { lectureId: id, text: "é".repeat(1024 * 1024 + 1), expected: null }), /at most 2 MiB/);
  assert.equal(existsSync(path.join(dataDirectory, "courses.json")), false);
});

test("notes are one Markdown file per lecture, and a stale window can't overwrite them", async t => {
  const { change, call, dataDirectory } = await backend(t);
  const id = (await change("save-lecture", lecture("One"))).lectures[0]!.id;
  const file = path.join(dataDirectory, "lectures", id, "notes.md");
  const save = (text: string, expected: string | null) => call<SaveResult>("save-notes", { lectureId: id, text, expected });
  assert.deepEqual(await call("read-notes", { lectureId: id }), { text: "", revision: null });
  assert.deepEqual(await save("", null), { status: "saved", revision: null });
  assert.equal(existsSync(file), false);
  const [a, b] = await Promise.all([save("# Ax = b\n$\\pi$ 🚀", null), save("Other window", null)]);
  assert.deepEqual([a.status, b.status], ["saved", "conflict"]);
  assert.equal(await readFile(file, "utf8"), "# Ax = b\n$\\pi$ 🚀");
  const prior = await call<NoteSnapshot>("read-notes", { lectureId: id });
  assert.deepEqual(await save(prior.text, null), { status: "saved", revision: prior.revision }, "a retry of the same text succeeds");
  await writeFile(file, "Edited outside the app");
  assert.equal((await save("Mine", prior.revision)).status, "conflict");
  assert.equal(await readFile(file, "utf8"), "Edited outside the app");
});

test("imports stay separate documents, and removing one leaves the notes and other imports", async t => {
  const { change, call, dataDirectory } = await backend(t);
  const id = (await change("save-lecture", lecture("One"))).lectures[0]!.id;
  await call("save-notes", { lectureId: id, text: "Mine", expected: null });
  await change("add-import", { lectureId: id, name: "week 1.pdf", markdown: "--- Page 1 ---\n\nText", notices: ["Skipped 1 image-only page"] });
  let { imports } = (await change("add-import", { lectureId: id, name: "week 1.pdf", markdown: "Second", notices: [] })).lectures[0]!;
  assert.deepEqual(imports.map(entry => [entry.name, entry.notices.length]), [["week 1.pdf", 1], ["week 1.pdf", 0]]);
  assert.deepEqual(await call("read-import", { lectureId: id, importId: imports[0]!.id }), { text: "--- Page 1 ---\n\nText" });
  const removed = imports[0]!.id;
  imports = (await change("delete-import", { lectureId: id, importId: removed })).lectures[0]!.imports;
  assert.deepEqual(await readdir(path.join(dataDirectory, "lectures", id, "imported")), [`${imports[0]!.id}.md`]);
  await assert.rejects(call("read-import", { lectureId: id, importId: removed }), /no longer exists/);
  assert.equal((await call<NoteSnapshot>("read-notes", { lectureId: id })).text, "Mine");
});

test("deleting a course keeps its lectures, and deleting a lecture removes only its own files", async t => {
  const { change, call, dataDirectory } = await backend(t);
  const course = (await change("save-course", { title: "Course" })).courses[0]!.id;
  await change("save-lecture", lecture("One", { courseId: course, number: 1 }));
  let library = await change("save-lecture", lecture("Two", { courseId: course, number: 2 }));
  const [one, two] = library.lectures.map(item => item.id) as [string, string];
  for (const lectureId of [one, two]) await call("save-notes", { lectureId, text: "Kept", expected: null });
  library = await change("delete-course", { id: course });
  assert.deepEqual([library.courses, library.lectures.map(item => [item.courseId, item.number])], [[], [[undefined, 1], [undefined, 2]]]);
  library = await change("delete-lecture", { id: one });
  assert.deepEqual(library.lectures.map(item => item.id), [two]);
  assert.deepEqual(await readdir(path.join(dataDirectory, "lectures")), [two]);
  await assert.rejects(call("save-notes", { lectureId: one, text: "Late save", expected: null }), /no longer exists/);
  assert.deepEqual(await readdir(path.join(dataDirectory, "lectures")), [two], "a late save doesn't bring a deleted lecture back");
});

test("a damaged or newer index is refused and left alone, and unknown fields survive a change", async t => {
  const { change, call, index, dataDirectory } = await backend(t);
  const file = path.join(dataDirectory, "courses.json");
  for (const text of ["{", '{"version":2,"courses":[],"lectures":[]}', '{"version":1,"courses":[{"id":"x"}],"lectures":[]}']) {
    await writeFile(file, text);
    await assert.rejects(call("get-library"), /courses\.json could not be read/);
    await assert.rejects(change("save-course", { title: "A" }), /Nothing was changed/);
    assert.equal(await readFile(file, "utf8"), text);
  }
  await rm(file);
  const { id } = (await change("save-lecture", lecture("One"))).lectures[0]!;
  const stored = await index();
  await writeFile(file, JSON.stringify({ ...stored, lectures: [{ ...stored.lectures[0], description: "Added by a later version" }] }));
  await change("save-lecture", { id, ...lecture("Renamed") });
  assert.equal((await index() as unknown as { lectures: { description: string }[] }).lectures[0]!.description, "Added by a later version");
});

test("a lecture has one transcript with its source, and replacing or removing it leaves the notes", async t => {
  const { change, call, dataDirectory } = await backend(t);
  const id = (await change("save-lecture", lecture("One"))).lectures[0]!.id;
  const file = path.join(dataDirectory, "lectures", id, "transcript.json");
  const set = async (values: object) => (await change("set-transcript", { lectureId: id, notices: [], ...values })).lectures[0]!.transcript!;
  await call("save-notes", { lectureId: id, text: "Mine", expected: null });
  const first = await set({ text: "1\n00:00:01,000 --> 00:00:02,000\nHi.\n", name: "one.srt", sourceUrl: "https://ocw.mit.edu/18-06", licence: " CC BY-NC-SA 4.0 " });
  assert.deepEqual([first.format, first.origin, first.name, first.sourceUrl, first.licence, first.file], ["srt", "upload", "one.srt", "https://ocw.mit.edu/18-06", "CC BY-NC-SA 4.0", `lectures/${id}/transcript.json`]);
  assert.deepEqual(await call("read-transcript", { lectureId: id }), { cues: [{ startSec: 1, endSec: 2, text: "Hi." }] });
  await assert.rejects(set({ text: "  " }), /contains no text/);
  await assert.rejects(set({ text: "x", sourceUrl: "javascript:alert(1)" }), /full web link/);
  assert.equal((await call<Library>("get-library")).lectures[0]!.transcript!.id, first.id, "a refused transcript replaces nothing");
  const second = await set({ text: "--- Page 1 ---\n\nBye.", pdf: true, notices: ["Skipped 1 image-only page"] });
  assert.notEqual(second.id, first.id);
  assert.deepEqual([second.format, second.name, second.sourceUrl, second.notices.length], ["pdf-text", undefined, undefined, 1]);
  assert.deepEqual(await call("read-transcript", { lectureId: id }), { cues: [{ text: "Bye." }] });
  const sourced = (await change("save-transcript-source", { lectureId: id, sourceUrl: "https://see.stanford.edu/", licence: "" })).lectures[0]!.transcript!;
  assert.deepEqual([sourced.id, sourced.sourceUrl, sourced.licence], [second.id, "https://see.stanford.edu/", undefined]);
  const renamed = (await change("save-lecture", { id, ...lecture("Renamed") })).lectures[0]!;
  assert.equal(renamed.transcript!.id, second.id, "editing the lecture keeps its transcript");
  assert.equal((await change("delete-transcript", { lectureId: id })).lectures[0]!.transcript, undefined);
  assert.equal(existsSync(file), false);
  await assert.rejects(call("read-transcript", { lectureId: id }), /no transcript/);
  assert.equal((await call<NoteSnapshot>("read-notes", { lectureId: id })).text, "Mine");
});

test("a description is saved with the lecture and can be cleared", async t => {
  const { change } = await backend(t);
  const id = (await change("save-lecture", lecture("One"))).lectures[0]!.id;
  const save = async (description: string) => (await change("save-description", { lectureId: id, description })).lectures[0]!.description;
  assert.equal(await save(" - Pivots\n- Singular matrices \n"), "- Pivots\n- Singular matrices");
  assert.equal((await change("save-lecture", { id, ...lecture("Renamed") })).lectures[0]!.description, "- Pivots\n- Singular matrices");
  await assert.rejects(save("x".repeat(20_001)), /at most 20,000/);
  assert.equal(await save("  "), undefined);
});
