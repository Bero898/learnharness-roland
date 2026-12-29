/** Times such as [12:34] or [1:02:03] typed in the notes. An index such as
 * a[10:20] and a Markdown link such as [12:34](…) are not times. */
const TIME = /(?<![\w\])])\[(?:(\d{1,2}):(?=\d{2}:))?(\d{1,3}):([0-5]\d)\](?!\()/g;

export interface TypedTime { from: number; to: number; label: string; seconds: number }

export function findTimes(text: string, offset = 0): TypedTime[] {
  return Array.from(text.matchAll(TIME), match => {
    const [source, hours, minutes, seconds] = match;
    return { from: offset + match.index, to: offset + match.index + source.length, label: source.slice(1, -1),
      seconds: Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds) };
  });
}

/** The same YouTube video, starting at a time. null for any other link. */
export function youtubeAt(videoUrl: string | undefined, seconds: number): string | null {
  let url: URL;
  try { url = new URL(videoUrl ?? ""); } catch { return null; }
  const host = url.hostname.replace(/^(?:www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined;
  if (host === "youtu.be") id = parts[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = parts[0] === "watch" ? url.searchParams.get("v") : ["embed", "live", "shorts", "v"].includes(parts[0] ?? "") ? parts[1] : null;
  }
  if (!id || !/^[\w-]{6,20}$/.test(id)) return null;
  const target = new URL("https://www.youtube.com/watch");
  target.searchParams.set("v", id);
  for (const key of ["list", "index"]) {
    const value = url.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }
  target.searchParams.set("t", `${seconds}s`);
  return target.href;
}
