import assert from "node:assert/strict";
import { test } from "node:test";
import { sortLectures, type Lecture } from "../src/model.ts";
import { findTimes, youtubeAt } from "../src/times.ts";

test("finds typed times, not indexes, links or impossible times", () => {
  const text = "[0:05] start, [12:34] pivots, [1:02:03] end, [75:00] long. a[10:20] [12:34](https://x.test) [12:99] [12] f(x)[1:20] 12:34";
  assert.deepEqual(findTimes(text, 100).map(time => [time.label, time.seconds, text.slice(time.from - 100, time.to - 100)]), [
    ["0:05", 5, "[0:05]"], ["12:34", 754, "[12:34]"], ["1:02:03", 3723, "[1:02:03]"], ["75:00", 4500, "[75:00]"],
  ]);
});

test("a time leads into the same YouTube video, and nowhere for other links", () => {
  const at = "https://www.youtube.com/watch?v=QVKj3LADCnA&t=754s";
  for (const link of ["https://www.youtube.com/watch?v=QVKj3LADCnA&t=10", "https://youtu.be/QVKj3LADCnA?si=x", "https://m.youtube.com/live/QVKj3LADCnA", "https://www.youtube-nocookie.com/embed/QVKj3LADCnA?start=3"]) assert.equal(youtubeAt(link, 754), at, link);
  assert.equal(youtubeAt("https://www.youtube.com/watch?v=QVKj3LADCnA&list=PLE7DDD91010BC51F8&index=2", 5), "https://www.youtube.com/watch?v=QVKj3LADCnA&list=PLE7DDD91010BC51F8&index=2&t=5s");
  for (const link of [undefined, "", "https://ocw.mit.edu/lecture", "https://www.youtube.com/playlist?list=PL1", "https://youtube.com.evil.test/watch?v=QVKj3LADCnA", "https://youtu.be/"]) assert.equal(youtubeAt(link, 5), null, link);
});

test("numbered lectures come first in order, then the rest by title", () => {
  const make = (title: string, number?: number) => ({ title, number }) as Lecture;
  assert.deepEqual(sortLectures([make("Zeta"), make("Lecture 10"), make("Ten", 10), make("Lecture 2"), make("Two", 2)]).map(item => item.title), ["Two", "Ten", "Lecture 2", "Lecture 10", "Zeta"]);
});
