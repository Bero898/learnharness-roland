/** Functional smoke of the Lecture Notes page in the actual app. Font mocking is only
 * for this offline behavior check. Set LECTURE_NOTES_SHOTS to a folder to keep pictures. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import puppeteer from "puppeteer-core";
import { stopOwnedSmokeServer } from "../../../scripts/lib/owned-smoke-lifetime.mjs";

const root = path.resolve(import.meta.dirname, "../../..");
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
assert.ok(fs.existsSync(chrome), "Set CHROME_PATH to local Chrome/Chromium");
assert.ok(fs.existsSync(path.join(root, "core-plugins/lecture-notes/manifest.json")), "Stage Lecture Notes with npm run plugins:build-core");
const shots = process.env.LECTURE_NOTES_SHOTS;
const home = fs.mkdtempSync(path.join(os.tmpdir(), "lh-lecture-notes-"));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let server, browser, page, logs = "";
try {
  const data = path.join(home, "data"), auth = path.join(home, "auth.json");
  const records = path.join(data, "core-plugin-data/lecture-notes");
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(auth, "{}");
  const require = createRequire(import.meta.url);
  const { getFontAxes } = require("next/dist/compiled/@next/font/dist/google/get-font-axes.js");
  const { getGoogleFontsUrl } = require("next/dist/compiled/@next/font/dist/google/get-google-fonts-url.js");
  const fonts = Object.fromEntries(["JetBrains Mono", "Source Sans 3"].map(family => [getGoogleFontsUrl(family, getFontAxes(family, ["variable"], ["normal"]), "swap"), `@font-face { font-family:'${family}';src:local('Arial');font-weight:100 900; }`]));
  fs.writeFileSync(path.join(home, "fonts.cjs"), `module.exports=${JSON.stringify(fonts)};`);
  const listener = net.createServer(); listener.listen(0, "127.0.0.1"); await once(listener, "listening");
  const port = listener.address().port; await new Promise(resolve => listener.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const env = { PATH: process.env.PATH, HOME: home, TMPDIR: home, LH_DATA_DIR: data, LH_AUTH_FILE: auth, LH_IGNORE_ENV_KEYS: "1", NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(home, "fonts.cjs") };
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: root, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", chunk => { logs += chunk; }); server.stderr.on("data", chunk => { logs += chunk; });
  const deadline = Date.now() + 60_000;
  while (!logs.includes("Ready in")) {
    if (server.exitCode !== null || Date.now() > deadline) throw new Error("Dev server did not start");
    await delay(100);
  }
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, userDataDir: path.join(home, "browser"), env,
    args: ["--disable-background-networking", "--disable-sync", "--no-first-run", "--disable-default-apps", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : [])] });
  page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: shots ? 2 : 1 });
  page.setDefaultTimeout(20_000);
  const errors = [], forbidden = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== origin) return request.abort();
    if (request.method() === "POST" && /^\/api\/(?:chat|stt)(?:\/|$)/.test(url.pathname)) forbidden.push(url.pathname);
    return request.continue();
  });
  const view = `${origin}/plugins/lecture-notes/lectures`;
  const text = (selector, value) => page.waitForFunction((selector, value) => [...document.querySelectorAll(selector)].some(node => node.textContent.includes(value)), {}, selector, value);
  const gone = (selector, value) => page.waitForFunction((selector, value) => ![...document.querySelectorAll(selector)].some(node => node.textContent.includes(value)), {}, selector, value);
  /** Click the visible control with this exact accessible name or text. */
  const press = async name => {
    const handle = await page.waitForFunction(name => [...document.querySelectorAll('button, [role="menuitem"], [role="radio"]')].find(node =>
      (node.getAttribute("aria-label") ?? node.textContent.trim()) === name && node.getClientRects().length && !node.disabled), {}, name);
    await handle.asElement().click();
  };
  const fill = async (label, value) => {
    const input = await page.waitForSelector(`[role="dialog"] input[aria-label="${label}"]`, { visible: true });
    await input.click({ count: 3 });
    await page.keyboard.press("Backspace");
    await input.type(value);
  };
  const closed = () => page.waitForSelector(".lh-lecture-notes-dialog", { hidden: true });
  const shot = async name => { if (shots) { await delay(400); await page.screenshot({ path: path.join(shots, `${name}.png`) }); } };
  const editor = ".lh-lecture-notes-note .cm-content";
  const index = () => JSON.parse(fs.readFileSync(path.join(records, "courses.json"), "utf8"));
  const eventually = async (check, what) => {
    for (let i = 0; i < 80; i++) { try { if (check()) return; } catch { /* Not written yet. */ } await delay(50); }
    assert.fail(what);
  };

  // Disabled by default, and nothing is written before the learner creates something.
  await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 120_000 });
  const plugin = await page.evaluate(async () => (await (await fetch("/api/plugins")).json()).plugins.find(item => item.id === "lecture-notes"));
  assert.deepEqual([plugin.origin, plugin.enabled, plugin.status], ["core", false, "disabled"]);
  await page.evaluate(async () => {
    const response = await fetch("/api/plugins/lecture-notes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: true }) });
    if (!response.ok) throw new Error(await response.text());
  });
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await press("Lecture Notes");
  await text(".lh-lecture-notes-muted", "No lectures yet");
  assert.equal(new URL(page.url()).pathname, "/plugins/lecture-notes/lectures");
  assert.equal(fs.existsSync(path.join(records, "courses.json")), false);

  // A course, a lecture inside it with the next number filled in, and one outside it.
  await press("New course");
  await press("Create course");
  await text('.lh-lecture-notes-dialog [role="alert"]', "Enter a course title");
  await fill("Title", "Linear Algebra"); await fill("Provider (optional)", "MIT OCW"); await fill("Course page (optional)", "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/");
  await page.keyboard.press("Enter"); await closed();
  for (const [title, link] of [["The geometry of linear equations", "https://www.youtube.com/watch?v=J7DzL2_Na80"], ["Elimination with matrices", ""]]) {
    await press("More for Linear Algebra"); await press("Add lecture");
    await fill("Title", title);
    if (link) await fill("Video link (optional)", link);
    if (link) await shot("new-lecture");
    await press("Create lecture"); await closed();
    await text(".lh-lecture-notes-open", title);
  }
  await press("New lecture"); await fill("Title", "A talk on type theory"); await press("Create lecture"); await closed();
  await text(".lh-lecture-notes-open", "A talk on type theory");
  assert.deepEqual(await page.$$eval(".lh-lecture-notes-open", nodes => nodes.map(node => node.textContent)), ["1. The geometry of linear equations", "2. Elimination with matrices", "A talk on type theory"]);

  // Notes autosave as Markdown, survive a reload, and a typed time leads into the video.
  await press("1. The geometry of linear equations");
  await page.waitForSelector(editor, { visible: true });
  await page.click(editor);
  await page.keyboard.type("# Row picture\n\nTwo lines meet at a point [12:34], and `a[10:20]` is code.\n\nThe column picture asks for $x$ and $y$.");
  const lecture = index().lectures[0], notes = path.join(records, "lectures", lecture.id, "notes.md");
  await eventually(() => fs.readFileSync(notes, "utf8").endsWith("$x$ and $y$."), "notes were saved");
  assert.deepEqual(await page.$$eval(".lh-notes-time", nodes => nodes.map(node => [node.textContent, node.dataset.href])), [["[12:34]", "https://www.youtube.com/watch?v=J7DzL2_Na80&t=754s"]]);
  await page.evaluate(() => { window.opened = []; window.open = url => { window.opened.push(url); return null; }; });
  await page.click(".lh-notes-time");
  assert.deepEqual(await page.evaluate(() => window.opened), ["https://www.youtube.com/watch?v=J7DzL2_Na80&t=754s"]);
  await press("Watching");
  await eventually(() => index().lectures[0].status === "watching", "the label was saved");
  await page.waitForSelector(`${editor} .katex`, { visible: true });
  await shot("notes");
  // Half a screen, with the video beside it.
  await page.setViewport({ width: 640, height: 800, deviceScaleFactor: 1 });
  await page.waitForFunction(() => innerWidth === 640 && document.documentElement.scrollWidth <= innerWidth);
  await shot("narrow");
  await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: shots ? 2 : 1 });

  // Imports stay separate from the notes, and a file that can't be read says why.
  await press("Imported");
  const pdf = path.join(root, "tests/fixtures/sample-3page.pdf"), md = path.join(home, "week-1.md"), bad = path.join(home, "scan.docx");
  fs.writeFileSync(md, "## From another editor\n\n- Pivots\n- Singular matrices\n"); fs.writeFileSync(bad, Buffer.from([0x50, 0x4b, 3, 4, 0, 0xff]));
  const picker = await page.waitForSelector('input[aria-label="Documents to import"]');
  await picker.uploadFile(md, bad, pdf);
  await text(".lh-lecture-notes-document button", "sample-3page.pdf");
  await text('[role="alert"]', "scan.docx: Only Markdown, text and PDF files");
  assert.deepEqual(index().lectures[0].imports.map(item => item.name), ["week-1.md", "sample-3page.pdf"]);
  await press("week-1.md");
  await text(".lh-lecture-notes-import h2", "From another editor");
  await shot("imported");
  await press("week-1.md"); await press("sample-3page.pdf");
  await text(".lh-lecture-notes-import", "check the result against the original");
  await press("Remove"); await press("Remove document"); await closed();
  await gone(".lh-lecture-notes-document button", "sample-3page.pdf");
  assert.equal(fs.readdirSync(path.join(records, "lectures", lecture.id, "imported")).length, 1);
  assert.ok(fs.readFileSync(notes, "utf8").startsWith("# Row picture"));

  // A description stands in until there is a transcript. Its times lead into the video.
  await press("Transcript"); await press("Describe the lecture");
  await page.type('[role="dialog"] textarea[aria-label="Description"]', "- Row and column pictures"); await press("Save"); await closed();
  await text(".lh-lecture-notes-section li", "Row and column pictures");
  const srt = path.join(home, "lecture-1.srt");
  fs.writeFileSync(srt, Array.from({ length: 8 }, (_, i) => `${i + 1}\r\n00:0${Math.floor(i / 6)}:${i % 6}0,000 --> 00:0${Math.floor(i / 6)}:${i % 6}9,000\r\nSpoken line ${i + 1}.\r\n`).join("\r\n"));
  const transcriptPicker = await page.waitForSelector('input[aria-label="Transcript file"]');
  await transcriptPicker.uploadFile(srt);
  await fill("Source link (optional)", "https://ocw.mit.edu/courses/18-06/"); await fill("Licence (optional)", "CC BY-NC-SA 4.0");
  await press("Add transcript"); await closed();
  await text(".lh-lecture-notes-transcript", "Spoken line 8.");
  assert.deepEqual(await page.$$eval(".lh-lecture-notes-transcript p", nodes => nodes.map(node => [node.textContent, node.querySelector("a").href])), [
    ["0:00 Spoken line 1. Spoken line 2. Spoken line 3.", "https://www.youtube.com/watch?v=J7DzL2_Na80&t=0s"],
    ["0:30 Spoken line 4. Spoken line 5. Spoken line 6.", "https://www.youtube.com/watch?v=J7DzL2_Na80&t=30s"], ["1:00 Spoken line 7. Spoken line 8.", "https://www.youtube.com/watch?v=J7DzL2_Na80&t=60s"]]);
  await text(".lh-lecture-notes-stack > .lh-lecture-notes-muted", "Source: ocw.mit.edu. Licence: CC BY-NC-SA 4.0.");
  const inset = await page.evaluate(() => document.querySelector(".lh-lecture-notes-stack").getBoundingClientRect().top - document.querySelector(".lh-lecture-notes-body").getBoundingClientRect().top);
  assert.ok(inset >= 16, `the first line needs room below the header: ${inset}`);
  await shot("transcript");
  await press("Replace"); await press("Paste text");
  await page.type('[role="dialog"] textarea[aria-label="Transcript"]', "0:05\nPasted words\n0:40\nMore words"); await shot("replace-transcript"); await press("Replace transcript"); await closed();
  await text(".lh-lecture-notes-transcript", "More words");
  await press("Remove"); await press("Remove transcript"); await closed();
  await text(".lh-lecture-notes-section li", "Row and column pictures");
  assert.equal(fs.existsSync(path.join(path.dirname(notes), "transcript.json")), false);
  await shot("description");

  // A change made elsewhere is not overwritten.
  await press("My notes"); await page.waitForSelector(editor, { visible: true });
  fs.writeFileSync(notes, "Written outside the app");
  await page.click(editor); await page.keyboard.type("!");
  await text('.lh-lecture-notes-error [role="status"]', "changed outside this editor");
  assert.equal(fs.readFileSync(notes, "utf8"), "Written outside the app");
  await press("Load saved note"); await press("Replace draft with saved note");
  await text(editor, "Written outside the app");

  // Deleting the lecture asks, removes its folder and returns to the list. Deleting the course keeps the other lecture.
  await press("All lectures"); await shot("library");
  await press("1. The geometry of linear equations"); await page.waitForSelector(editor);
  await press("Delete"); await press("Delete lecture"); await closed();
  await text(".lh-lecture-notes-open", "2. Elimination with matrices");
  assert.equal(fs.existsSync(path.dirname(notes)), false);
  await press("More for Linear Algebra"); await press("Delete"); await press("Delete course"); await closed();
  await gone(".lh-lecture-notes-course", "Linear Algebra");
  await page.goto(view, { waitUntil: "domcontentloaded" });
  await text(".lh-lecture-notes-open", "Elimination with matrices");
  assert.deepEqual([index().courses, index().lectures.map(item => item.title)], [[], ["Elimination with matrices", "A talk on type theory"]]);
  assert.deepEqual([errors, forbidden], [[], []], "no page errors, and no model or speech requests");
  console.log("Lecture Notes browser check passed");
} catch (error) {
  console.error(logs.slice(-4000));
  if (shots) await page?.screenshot({ path: path.join(shots, "failure.png") }).catch(() => {});
  throw error;
} finally {
  try { await browser?.close(); }
  finally {
    await stopOwnedSmokeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
}
