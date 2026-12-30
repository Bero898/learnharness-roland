import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, parseTranscript, passages, readCues, writeCues } from "../src/transcripts.ts";

const texts = (source: string, options = {}) => parseTranscript(source, options).cues.map(cue => cue.text);

test("reads SRT with Windows line endings, markup, entities and hours", () => {
  const srt = "\uFEFF1\r\n00:00:01,500 --> 00:00:04,000\r\n<i>Hi.</i> This is\r\nlecture one.\r\n\r\n2\r\n01:02:03,250 --> 01:02:05,000\r\n{\\an8}If a &lt; b, or a < b &amp; c\r\n";
  assert.deepEqual(parseTranscript(srt, { name: "one.srt" }), { format: "srt", cues: [
    { startSec: 1.5, endSec: 4, text: "Hi. This is lecture one." }, { startSec: 3723.25, endSec: 3725, text: "If a < b, or a < b & c" }] });
});

test("reads imperfect SRT: no blank line between cues, no numbers, blank lines inside text, a number as text", () => {
  assert.deepEqual(texts("1\n00:00:01,000 --> 00:00:02,000\nOne\n2\n00:00:02,000 --> 00:00:03,000\nTwo\n\n00:00:03.000 --> 00:00:04.000\nThree\n \nstill three\n\n4\n00:00:05,000 --> 00:00:06,000\n42\n\n5\n00:00:07,000 --> 00:00:08,000\n\n6\n00:00:09,000 --> 00:00:10,000\nEnd"),
    ["One", "Two", "Three still three", "42", "End"]);
});

test("reads WebVTT, skipping notes, styles and cue names, and keeps speakers", () => {
  const vtt = "WEBVTT - Lecture\nKind: captions\n\nNOTE A comment\n--> not a time\n\nSTYLE\n::cue { color: red }\n\nintro\n00:01.000 --> 00:03.000 align:start position:0%\n<v Gilbert Strang>Hi.\n\n01:00:00.000 --> 01:00:02.000\n<c.yellow>Pivots</c>";
  assert.deepEqual(parseTranscript(vtt), { format: "vtt", cues: [{ startSec: 1, endSec: 3, text: "Gilbert Strang: Hi." }, { startSec: 3600, endSec: 3602, text: "Pivots" }] });
});

test("rolling captions are not repeated, but a repeated answer is kept", () => {
  const rolling = "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n \nlinear<00:00:00.500><c> algebra</c>\n\n00:00:02.000 --> 00:00:02.010\nlinear algebra\n \n\n00:00:02.010 --> 00:00:04.000\nlinear algebra\nis<c> useful</c>\n\n00:00:04.000 --> 00:00:04.010\nis useful\n ";
  assert.deepEqual(texts(rolling), ["linear algebra", "is useful"]);
  assert.deepEqual(texts("WEBVTT\n\n00:01.000 --> 00:02.000\nYes.\n\n00:02.000 --> 00:03.000\nYes."), ["Yes.", "Yes."]);
});

test("reads times from a pasted transcript panel, on their own line or before the text", () => {
  const panel = [{ startSec: 0, text: "hello everyone" }, { startSec: 65, text: "today: pivots and rows" }, { startSec: 3723, text: "bye" }];
  assert.deepEqual(parseTranscript("0:00\nhello everyone\n1:05\n1 minute, 5 seconds\ntoday: pivots\nand rows\n1:02:03\nbye\n"), { format: "text", cues: panel });
  assert.deepEqual(parseTranscript("[0:00] hello everyone\n[1:05] today: pivots and rows\n[1:02:03] bye").cues, panel);
});

test("plain text and PDF text become paragraphs without times", () => {
  assert.deepEqual(parseTranscript("First line\nsame paragraph.\n\nThe ratio 16:9 matters.\n"), { format: "text", cues: [{ text: "First line same paragraph." }, { text: "The ratio 16:9 matters." }] });
  assert.deepEqual(texts("9:30\nDoors open\n8:00\nBreakfast"), ["9:30 Doors open 8:00 Breakfast"], "times that run backwards are text");
  assert.deepEqual(parseTranscript("--- Page 1 ---\n\nPROFESSOR: Hi.\n\n--- Page 2 ---\n\nBye.", { pdf: true }), { format: "pdf-text", cues: [{ text: "PROFESSOR: Hi." }, { text: "Bye." }] });
});

test("refuses a transcript without text, and a caption file without captions", () => {
  for (const [source, options, reason] of [["  \n\n ", {}, /contains no text/], ["WEBVTT\n\nNOTE empty", {}, /no text/], ["Just words", { name: "lecture.SRT" }, /No captions with times/],
    ["1\n00:00:01,000 --> 00:00:02,000\n\n", {}, /no text/]] as const) assert.throws(() => parseTranscript(source, options), reason, source);
});

test("saved cues survive a round trip, and damaged ones are refused", () => {
  const cues = [{ startSec: 1.5, endSec: 2, text: "“Quoted”\u2028" }, { text: "No time" }];
  assert.deepEqual(readCues(writeCues(cues)), cues);
  assert.equal(writeCues(cues).split("\n").length, 5);
  for (const text of ["", "{}", '[{"text":1}]', '[{"text":"a","startSec":"1"}]', "[null]"]) assert.throws(() => readCues(text), /damaged/, text);
});

test("captions are joined into half-minute passages with a readable time", () => {
  const cues = [0, 10, 29, 30, 65].map(startSec => ({ startSec, endSec: startSec + 1, text: String(startSec) }));
  assert.deepEqual(passages(cues), [{ startSec: 0, text: "0 10 29" }, { startSec: 30, text: "30" }, { startSec: 65, text: "65" }]);
  assert.deepEqual(passages([{ text: "a" }, { text: "b" }]), [{ text: "a" }, { text: "b" }]);
  assert.deepEqual([0, 65.9, 3723].map(clock), ["0:00", "1:05", "1:02:03"]);
});
