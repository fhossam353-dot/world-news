import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../public/news.js";
import { related } from "../public/similar.js";
import { pickAlert, remember } from "../public/alerts.js";

const NOW = new Date(2026, 11, 25, 12, 0).getTime();
let n = 0;
const story = (source, title, extra = {}) =>
  classify({ source, title, sourceName: source, summary: "", region: "world", lang: "ar", date: NOW - 6e5, url: `https://example.com/${++n}`, ...extra });
const prefs = { on: true, topics: ["war"], places: [] };

test("finds the same story in other sources", () => {
  const a = story("a", "توقيع اتفاق وقف إطلاق النار في جنيف بعد مفاوضات طويلة");
  const b = story("b", "جنيف: مفاوضات طويلة تنتهي بتوقيع اتفاق لوقف إطلاق النار");
  const c = story("c", "أسعار الذهب ترتفع بعد قرار البنك المركزي");
  const same = story("a", "توقيع اتفاق وقف إطلاق النار في جنيف");
  const old = story("d", "توقيع اتفاق وقف إطلاق النار في جنيف", { date: NOW - 60 * 36e5 });
  assert.deepEqual(related(a, [a, b, c, same, old]), [b]);
});

test("compares across languages only through the Arabic title", () => {
  const ar = story("a", "زلزال قوي يضرب سواحل اليابان الشمالية");
  const en = story("b", "Strong earthquake strikes northern Japan coast", { lang: "en" });
  assert.equal(related(ar, [en]).length, 0);
  assert.equal(related(ar, [en], (x) => (x === en ? "زلزال قوي يضرب ساحل شمال اليابان" : x.title)).length, 1);
});

test("alerts on wanted news that is urgent or widely reported", () => {
  const lone = story("a", "قصف على مدينة حدودية");
  const urgent = story("a", "عاجل: قصف على مدينة حدودية");
  const pair = [story("a", "غارات جديدة على ميناء رئيسي في اليمن"), story("b", "اليمن: غارات جديدة على ميناء رئيسي")];
  const money = story("a", "عاجل: ارتفاع أسعار النفط");
  assert.equal(pickAlert([lone, money], prefs, {}, NOW), null);
  assert.equal(pickAlert([lone, urgent], prefs, {}, NOW).story, urgent);
  assert.equal(pickAlert(pair, prefs, {}, NOW).others.length, 1);
  assert.equal(pickAlert([money], { ...prefs, topics: [], places: [] }, {}, NOW), null);
  assert.ok(pickAlert(pair, { on: true, topics: [], places: ["اليمن"] }, {}, NOW));
});

test("stays quiet when off, at night, too soon, or already told", () => {
  const urgent = story("a", "عاجل: قصف على مدينة حدودية كبيرة");
  const later = NOW + 2 * 36e5;
  const log = remember({}, urgent, NOW);
  assert.equal(pickAlert([urgent], { ...prefs, on: false }, {}, NOW), null);
  assert.equal(pickAlert([urgent], prefs, {}, new Date(2026, 11, 25, 12, 10).setHours(3)), null);
  assert.equal(pickAlert([story("b", "عاجل: هجوم آخر")], prefs, log, NOW + 6e5), null);
  assert.equal(pickAlert([urgent, story("b", "قصف على مدينة حدودية كبيرة عاجل")], prefs, log, later), null);
});
