import type { TranscriptFormat } from "./transcripts.ts";

/** The plugin's own records. `courses.json` holds this index; notes, imported
 * documents and transcripts are separate files beside it. */
export const LIBRARY_VERSION = 1;
export const STATUSES = ["planned", "watching", "watched"] as const;
export type LectureStatus = typeof STATUSES[number];
/** The largest Markdown document, matching the host's document converter. */
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;

export interface Course {
  id: string;
  title: string;
  /** For example "MIT OCW". Free text. */
  provider?: string;
  url?: string;
  createdAt: string;
  updatedAt: string;
}

/** One converted import. Its text is `lectures/<lectureId>/imported/<id>.md`. */
export interface ImportedDocument {
  id: string;
  /** The original file name, shown to the learner. */
  name: string;
  importedAt: string;
  /** What the converter warned about, such as skipped pages. */
  notices: string[];
}

/** The lecture's one transcript. Its cues are in `file`, relative to the data folder. */
export interface TranscriptRef {
  id: string;
  origin: "upload" | "ocw";
  /** The uploaded file's name. Absent when the text was pasted. */
  name?: string;
  sourceUrl?: string;
  licence?: string;
  retrievedAt: string;
  format: TranscriptFormat;
  file: string;
  /** What the converter warned about, such as skipped pages. */
  notices: string[];
}

export interface Lecture {
  id: string;
  /** Absent for a lecture outside any course. */
  courseId?: string;
  /** Position inside its course. */
  number?: number;
  title: string;
  /** A link only. The video plays outside the app. */
  video?: { url: string };
  status: LectureStatus;
  imports: ImportedDocument[];
  /** What the lecture is about, in the learner's words. Used when there is no transcript. */
  description?: string;
  transcript?: TranscriptRef;
  createdAt: string;
  updatedAt: string;
}

export interface Library { version: typeof LIBRARY_VERSION; courses: Course[]; lectures: Lecture[] }

export interface CourseInput { id?: string; title: string; provider?: string; url?: string }
export interface LectureInput { id?: string; title: string; courseId?: string; number?: number; videoUrl?: string; status: LectureStatus }

export const emptyLibrary = (): Library => ({ version: LIBRARY_VERSION, courses: [], lectures: [] });

export interface TranscriptSource { sourceUrl?: string; licence?: string }
export const MAX_DESCRIPTION = 20_000;

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields => !!value && typeof value === "object" && !Array.isArray(value);
const ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function requireId(value: unknown, what: string): string {
  if (typeof value !== "string" || !ID.test(value)) throw new Error(`Expected a valid ${what} ID.`);
  return value;
}
function shortText(value: unknown, what: string): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!text) throw new Error(`Enter a ${what}.`);
  if (text.length > 300) throw new Error(`The ${what} can have at most 300 characters.`);
  return text;
}
/** Only web links are kept, because these are opened with one click. */
export function webUrl(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  let url: URL | undefined;
  try { url = new URL(text); } catch { /* Refused below. */ }
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:") || text.length > 2000) {
    throw new Error("Enter a full web link, starting with https:// or http://.");
  }
  return url.href;
}
const blank = (value: unknown) => value === undefined || value === null || (typeof value === "string" && !value.trim());

/** Validate what the learner typed. */
export function courseInput(value: unknown): CourseInput {
  if (!isObject(value)) throw new Error("Expected a course.");
  const provider = blank(value.provider) ? undefined : shortText(value.provider, "provider");
  return {
    ...(value.id === undefined ? {} : { id: requireId(value.id, "course") }),
    title: shortText(value.title, "course title"),
    ...(provider ? { provider } : {}),
    ...(blank(value.url) ? {} : { url: webUrl(value.url) }),
  };
}
export function lectureInput(value: unknown): LectureInput {
  if (!isObject(value)) throw new Error("Expected a lecture.");
  const { number, status } = value;
  if (number !== undefined && !(Number.isSafeInteger(number) && (number as number) >= 0 && (number as number) <= 9999)) {
    throw new Error("A lecture number must be a whole number from 0 to 9999.");
  }
  if (!STATUSES.includes(status as LectureStatus)) throw new Error("Expected planned, watching or watched.");
  return {
    ...(value.id === undefined ? {} : { id: requireId(value.id, "lecture") }),
    title: shortText(value.title, "lecture title"),
    ...(value.courseId === undefined ? {} : { courseId: requireId(value.courseId, "course") }),
    ...(number === undefined ? {} : { number: number as number }),
    ...(blank(value.videoUrl) ? {} : { videoUrl: webUrl(value.videoUrl) }),
    status: status as LectureStatus,
  };
}

/** Where a transcript came from. Both parts are optional. */
export function transcriptSource(value: unknown): TranscriptSource {
  if (!isObject(value)) throw new Error("Expected a transcript source.");
  return {
    ...(blank(value.sourceUrl) ? {} : { sourceUrl: webUrl(value.sourceUrl) }),
    ...(blank(value.licence) ? {} : { licence: shortText(value.licence, "licence") }),
  };
}

/** Read the stored index. Refuse an unknown or damaged one, so that nothing
 * rewrites records it doesn't understand. Unknown extra fields are kept. */
export function parseLibrary(text: string): Library {
  const damaged = (detail: string) => new Error(`courses.json could not be read (${detail}). Nothing was changed.`);
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw damaged("it is not valid JSON"); }
  if (!isObject(value)) throw damaged("it is not an object");
  if (value.version !== LIBRARY_VERSION) throw damaged(`its format version is ${JSON.stringify(value.version)}, and this version of Lecture Notes reads ${LIBRARY_VERSION}`);
  const { courses, lectures } = value;
  if (!Array.isArray(courses) || !Array.isArray(lectures)) throw damaged("its lists are missing");
  const ids = new Set<string>();
  const record = (item: unknown, what: string): Fields => {
    if (!isObject(item) || typeof item.id !== "string" || !ID.test(item.id) || ids.has(item.id) || typeof item.title !== "string" ||
      typeof item.createdAt !== "string" || typeof item.updatedAt !== "string") throw damaged(`a ${what} is damaged`);
    ids.add(item.id);
    return item;
  };
  const optional = (item: Fields, key: string, type: string) => item[key] === undefined || typeof item[key] === type;
  const transcriptRef = (item: unknown) => item === undefined || isObject(item) && typeof item.id === "string" && ID.test(item.id) &&
    typeof item.retrievedAt === "string" && typeof item.format === "string" && Array.isArray(item.notices) &&
    (["name", "sourceUrl", "licence"] as const).every(key => optional(item, key, "string"));
  for (const item of courses) {
    const course = record(item, "course");
    if (!optional(course, "provider", "string") || !optional(course, "url", "string")) throw damaged("a course is damaged");
  }
  for (const item of lectures) {
    const lecture = record(item, "lecture");
    if (!optional(lecture, "courseId", "string") || !optional(lecture, "number", "number") || !optional(lecture, "description", "string") || !transcriptRef(lecture.transcript) || !STATUSES.includes(lecture.status as LectureStatus) ||
      !(lecture.video === undefined || isObject(lecture.video) && typeof lecture.video.url === "string") || !Array.isArray(lecture.imports) ||
      !lecture.imports.every(entry => isObject(entry) && typeof entry.id === "string" && ID.test(entry.id) && typeof entry.name === "string" &&
        typeof entry.importedAt === "string" && Array.isArray(entry.notices) && entry.notices.every(notice => typeof notice === "string"))) {
      throw damaged("a lecture is damaged");
    }
  }
  return value as unknown as Library;
}

const byTitle = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** Numbered lectures come first in order, then the others by title. */
export function sortLectures(lectures: readonly Lecture[]): Lecture[] {
  return [...lectures].sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || byTitle.compare(a.title, b.title));
}
export const sortCourses = (courses: readonly Course[]) => [...courses].sort((a, b) => byTitle.compare(a.title, b.title));
