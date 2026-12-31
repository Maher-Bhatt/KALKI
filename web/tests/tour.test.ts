import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import { duration, liveStart, timecode, timeline } from "../app/fx/tourStory.ts";
import { captions, controls } from "../app/fx/tourText.ts";
import { SITE_LOCALES } from "../lib/localeDetect.ts";

test("tour chapters form one timeline with a direct Live Copilot entry", () => {
  let position = 0;
  for (const chapter of timeline) {
    assert.equal(chapter.start, position);
    assert.ok(chapter.duration > 0);
    position += chapter.duration;
  }
  assert.equal(position, duration);
  assert.equal(timecode(61), "1:01");
  assert.equal(timeline.at(-1)?.id, "finish");
  assert.deepEqual(timeline.slice(liveStart, liveStart + 6).map(c => c.id),
    ["start", "sheet", "result", "act", "draft", "stop"]);
});

test("each website language covers every chapter and playback control", () => {
  for (const locale of SITE_LOCALES) {
    assert.deepEqual(Object.keys(captions[locale]).sort(), timeline.map(c => c.id).sort());
    for (const chapter of timeline) {
      const [title, text] = captions[locale][chapter.id];
      assert.ok(title.trim() && text.trim(), locale + "/" + chapter.id);
    }
    assert.deepEqual(Object.keys(controls[locale]).sort(), Object.keys(controls.en).sort());
  }
});

test("the Blender loops, static alternatives, original reel and product book ship together", () => {
  const size = (file: string) => statSync(new URL("../public/" + file, import.meta.url)).size;
  for (const model of ["bolt", "mic", "timer", "stack"]) {
    const base = "reel/tour/" + model;
    assert.ok(size(base + ".mp4") > 0 && size(base + ".mp4") < 800_000);
    assert.ok(size(base + ".webp") > 0 && size(base + ".webp") < 80_000);
  }
  assert.ok(size("reel/kalki-reel.mp4") > 0);
  assert.ok(size("KALKI-Product-Book.pdf") > 0);
  assert.ok(size("KALKI-Setup-Worksheet.pdf") > 0);
  assert.ok(size("product-book.jpg") > 0);
});
