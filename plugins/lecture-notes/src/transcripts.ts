/** A transcript as ordered cues. Plain text and PDF transcripts have no times. */
export interface Cue { startSec?: number; endSec?: number; text: string }
export type TranscriptFormat = "srt" | "vtt" | "text" | "pdf-text";
export const FORMAT_LABELS: Record<TranscriptFormat, string> = { srt: "SRT", vtt: "VTT", text: "text", "pdf-text": "PDF" };

const STAMP = String.raw`(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})`;
const TIMING = new RegExp(String.raw`^\s*${STAMP}\s*-->\s*${STAMP}(?:\s.*)?$`);
const seconds = (hours: string | undefined, minutes: string | undefined, rest: string | undefined, fraction = "0") =>
  Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(rest) + Number(`0.${fraction}`);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", nbsp: " ", lrm: "", rlm: "" };
/** Caption markup only, so that a comparison such as "a < b" stays. */
function plain(line: string): string {
  return line
    .replace(/<v(?:\.[\w.-]+)?\s+([^<>]+)>/g, "$1: ")
    .replace(/<\/?(?:[ibu]|ruby|rt)(?:\.[\w.-]+)?>|<\/?(?:c|v|lang|font)(?:[.\s][^<>]*)?>|<\d[\d:.]*>|\{\\[^{}]*\}/g, "")
    .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/\s+/g, " ").trim();
}

function captionCues(text: string, vtt: boolean): Cue[] {
  const cues: Cue[] = [];
  let previous: { end: number; last: string } | undefined;
  // A blank line ends a WebVTT cue. YouTube writes a line holding one space inside a cue.
  for (const block of text.split(vtt ? /\n{2,}/ : /\n(?:[ \t]*\n)+/)) {
    const lines = block.split("\n");
    const starts = lines.flatMap((line, index) => TIMING.test(line) ? [index] : []);
    if (!starts.length) {
      // SRT text that contains a blank line. In WebVTT this is a header, note or style.
      const rest = lines.map(plain).filter(Boolean).join(" ");
      const last = cues.at(-1);
      if (!vtt && last && rest) last.text += ` ${rest}`;
      continue;
    }
    starts.forEach((start, position) => {
      const next = starts[position + 1];
      // Without a blank line between cues, the next cue's number is not text.
      const end = next === undefined ? lines.length : next - (/^\s*\d+\s*$/.test(lines[next - 1]!) && next - 1 > start ? 1 : 0);
      const match = TIMING.exec(lines[start]!)!;
      const startSec = seconds(match[1], match[2], match[3], match[4]), endSec = seconds(match[5], match[6], match[7], match[8]);
      const raw = lines.slice(start + 1, end), spoken = raw.map(plain).filter(Boolean);
      // Rolling captions repeat the line before while the next one appears.
      if (vtt && raw.length > 1 && previous && startSec <= previous.end + 0.05 && spoken[0] === previous.last) spoken.shift();
      const all = raw.map(plain).filter(Boolean);
      previous = { end: endSec, last: all.at(-1) ?? previous?.last ?? "" };
      if (spoken.length) cues.push({ startSec, ...(endSec > startSec ? { endSec } : {}), text: spoken.join(" ") });
    });
  }
  return cues;
}

const TIMED_LINE = /^\[?(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\]?(?:\s+(.*))?$/;
const SPOKEN_TIME = /^(?:\d+ (?:hours?|minutes?|seconds?)(?:, )?)+$/;
/** Text copied from a transcript panel, where each part starts with its time. */
function timedCues(lines: string[]): Cue[] | null {
  const cues: Cue[] = [];
  for (const line of lines) {
    const match = TIMED_LINE.exec(line);
    const last = cues.at(-1);
    if (match) {
      const startSec = seconds(match[1], match[2], match[3]);
      if (last && startSec < last.startSec!) return null; // Not a running clock.
      cues.push({ startSec, text: match[4]?.trim() ?? "" });
    } else if (!last) return null;
    // The panel also spells the time out for screen readers.
    else if (last.text || !SPOKEN_TIME.test(line)) last.text = last.text ? `${last.text} ${line}` : line;
  }
  const spoken = cues.filter(cue => cue.text);
  return spoken.length > 1 ? spoken : null;
}

/** Read an uploaded or pasted transcript. Its content decides the format. */
export function parseTranscript(source: string, options: { name?: string; pdf?: boolean } = {}): { format: TranscriptFormat; cues: Cue[] } {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const vtt = /^WEBVTT(?:[ \t\n]|$)/.test(text);
  if (!options.pdf && (vtt || text.split("\n").some(line => TIMING.test(line)))) {
    const cues = captionCues(text, vtt);
    if (!cues.length) throw new Error("This transcript has times but no text.");
    return { format: vtt ? "vtt" : "srt", cues };
  }
  if (!options.pdf && /\.(?:srt|vtt)$/i.test(options.name ?? "")) throw new Error("No captions with times were found in this file.");
  const blocks = text.split(/\n(?:[ \t]*\n)+/).map(block => block.split("\n").map(line => line.trim()).filter(line => line && !(options.pdf && /^--- Page \d+ ---$/.test(line)))).filter(lines => lines.length);
  const cues = timedCues(blocks.flat()) ?? blocks.map(lines => ({ text: lines.join(" ") }));
  if (!cues.length) throw new Error("This transcript contains no text.");
  return { format: options.pdf ? "pdf-text" : "text", cues };
}

/** One cue per line, so that the file stays readable and backs up well. */
export const writeCues = (cues: readonly Cue[]) => `[\n${cues.map(cue => JSON.stringify(cue)).join(",\n")}\n]\n`;
export function readCues(text: string): Cue[] {
  let value: unknown;
  try { value = JSON.parse(text); } catch { /* Refused below. */ }
  const time = (item: unknown) => item === undefined || typeof item === "number" && Number.isFinite(item);
  if (!Array.isArray(value) || !value.every(cue => cue && typeof cue === "object" && typeof cue.text === "string" && time(cue.startSec) && time(cue.endSec))) {
    throw new Error("The saved transcript is damaged.");
  }
  return value as Cue[];
}

/** Captions are a few words each. Join them into passages of about half a minute. */
export function passages(cues: readonly Cue[], length = 30): Cue[] {
  const joined: Cue[] = [];
  for (const cue of cues) {
    const last = joined.at(-1);
    if (last?.startSec !== undefined && cue.startSec !== undefined && cue.startSec - last.startSec < length) last.text += ` ${cue.text}`;
    else joined.push({ ...(cue.startSec === undefined ? {} : { startSec: cue.startSec }), text: cue.text });
  }
  return joined;
}

export function clock(startSec: number): string {
  const total = Math.floor(startSec), pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(total / 3600), minutes = Math.floor(total / 60) % 60;
  return hours ? `${hours}:${pad(minutes)}:${pad(total % 60)}` : `${minutes}:${pad(total % 60)}`;
}
