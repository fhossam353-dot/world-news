import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../public/news.js";
import { related, relatedIn } from "../public/similar.js";
import { pickAlert, remember, pickBrief, briefDue, dayKey } from "../public/alerts.js";
import { topicTest, collect } from "../public/topics.js";
import { keepWar } from "../public/heat.js";
import { table } from "../public/rates.js";
import { keepStories, timeline } from "../public/archive.js";
import { mainNews } from "../public/alerts.js";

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

test("the word index finds exactly what comparing every pair finds", () => {
  const ar = "اتفاق هدنة مفاوضات جنيف قمة أسعار نفط زلزال اليابان مطار القاهرة وزير بنك انتخابات".split(" ");
  const en = "deal truce talks geneva summit prices oil earthquake japan airport cairo minister bank election".split(" ");
  let seed = 11;
  const any = (list) => list[(seed = (seed * 16807) % 2147483647) % list.length];
  const items = Array.from({ length: 240 }, (_, i) => {
    const lang = i % 3 ? "ar" : "en";
    return story(`s${i % 9}`, Array.from({ length: 5 }, () => any(lang === "ar" ? ar : en)).join(" "), { lang, date: NOW - (i % 60) * 36e5, arabic: i % 2 ? null : Array.from({ length: 5 }, () => any(ar)).join(" ") });
  });
  const arabic = (x) => (x.lang === "ar" ? x.title : x.arabic);
  const find = relatedIn(items, arabic);
  let found = 0;
  for (const one of items) {
    const want = related(one, items, arabic);
    found += want.length;
    assert.deepEqual(find(one).map((x) => x.url), want.map((x) => x.url));
  }
  assert.ok(found > 50);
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

test("alerts on followed topics too", () => {
  const news = story("a", "عاجل: انخفاض منسوب نهر النيل");
  assert.equal(pickAlert([news], { ...prefs, topics: [] }, {}, NOW), null);
  assert.ok(pickAlert([news], { ...prefs, topics: [] }, {}, NOW, ["نهر النيل"]));
});

test("follows a topic through its spellings only", () => {
  const test = (topic, title) => topicTest(topic)(story("a", title));
  assert.ok(test("السودان", "مساعدات جديدة للسودان"));
  assert.ok(test("السودان", "الحكومة السودانية تجتمع"));
  assert.ok(test("الدهب", "أسعار الذهب ترتفع"));
  assert.ok(test("سد النهضة", "مفاوضات سد النهضه تعود"));
  assert.ok(!test("مصر", "مصرع شخصين في حادث"));
  assert.ok(!test("سد النهضة", "افتتاح سد جديد"));
  assert.ok(!test("  ", "أي خبر"));
});

test("keeps older topic news without repeats", () => {
  const old = story("a", "خبر قديم عن السودان", { date: NOW - 10 * 864e5 });
  const gone = story("a", "خبر أقدم عن السودان", { date: NOW - 40 * 864e5 });
  const fresh = story("b", "خبر جديد عن السودان");
  const kept = collect(["السودان"], [fresh, old, story("c", "خبر عن المغرب")], { السودان: [old, gone], محذوف: [old] }, undefined, NOW);
  assert.deepEqual(kept, { السودان: [fresh, old] });
});

test("the brief takes the widest stories once each", () => {
  const wide = [story("a", "زلزال قوي يضرب شمال اليابان فجرا"), story("b", "اليابان: زلزال قوي يضرب الشمال فجرا"), story("c", "زلزال قوي فجرا يضرب شمال اليابان")];
  const rest = ["افتتاح متحف جديد", "بطولة الشطرنج تنطلق", "اكتشاف نوع نادر", "مهرجان السينما يبدأ", "قطار سريع يدخل الخدمة"].map((t, i) => story("abcab"[i], t, { date: NOW - i * 36e5 }));
  const brief = pickBrief([...rest, ...wide], undefined, NOW);
  assert.equal(brief.length, 5);
  assert.ok(wide.includes(brief[0]));
  assert.equal(brief.filter((x) => wide.includes(x)).length, 1);
});

test("the brief goes out once a day after its hour", () => {
  const at = (h) => new Date(2026, 11, 25, h, 10).getTime();
  const on = { on: true, hour: 8 };
  assert.ok(!briefDue(on, undefined, at(7)));
  assert.ok(briefDue(on, undefined, at(8)));
  assert.ok(!briefDue(on, undefined, at(14)));
  assert.ok(!briefDue(on, dayKey(at(8)), at(9)));
  assert.ok(!briefDue({ on: false, hour: 8 }, undefined, at(9)));
});

test("turns world prices into pounds per gram", () => {
  const rows = Object.fromEntries(table({ usd: 50, gold: 3110.34768 }).map(([name, value]) => [name, Math.round(value)]));
  assert.deepEqual(rows, { الدولار: 50, "دهب 24": 5000, "دهب 21": 4375, "دهب 18": 3750, الأوقية: 3110 });
  assert.equal(table({ usd: 50, gold: null }).length, 1);
  assert.equal(table({ usd: null, gold: 3000 }).length, 0);
});

test("the war map keeps a week of placed war news once each", () => {
  const fresh = story("a", "قصف على ميناء في اليمن");
  const older = story("b", "غارات على ميناء في اليمن", { date: NOW - 6 * 864e5 });
  const gone = story("b", "هجوم في اليمن", { date: NOW - 8 * 864e5 });
  const kept = keepWar([fresh, story("a", "قصف على مدينة"), story("a", "أسعار الذهب في مصر")], [older, gone, fresh], NOW);
  assert.deepEqual(kept.map((n) => n.url), [fresh.url, older.url]);
});

const DAY = 864e5;
test("the archive keeps two weeks of Arabic headlines, without sport", () => {
  const en = story("b", "Talks resume", { lang: "en" });
  const kept = keepStories([story("a", "قرار جديد في مصر"), story("a", "مباراة الليلة"), en], [story("a", "خبر قديم", { date: NOW - 20 * DAY }), story("a", "خبر من أسبوع", { date: NOW - 7 * DAY })], undefined, NOW);
  assert.deepEqual(kept.map((n) => n.title), ["قرار جديد في مصر", "خبر من أسبوع"]);
  assert.deepEqual(keepStories([en], [], () => "عودة المحادثات", NOW)[0].arabic, ["عودة المحادثات", ""]);
});

test("tells a story from its first day", () => {
  const noise = Array.from({ length: 60 }, (_, i) => story("abc"[i % 3], `${["أسعار الذهب", "وزير التعليم", "حالة الطقس", "مجلس النواب"][i % 4]} خبر رقم ${i} عن ${["المدارس", "الأسواق", "القاهرة"][i % 3]}`, { date: NOW - (i % 6) * DAY }));
  const start = story("a", "انطلاق مفاوضات سد النهضة في أديس أبابا", { date: NOW - 4 * DAY });
  const middle = story("b", "تعثر مفاوضات سد النهضة بعد يومين من الاجتماعات", { date: NOW - 2 * DAY });
  const twin = story("c", "بعد يومين من الاجتماعات تعثر مفاوضات سد النهضة", { date: NOW - 2 * DAY });
  const now = story("a", "مصر تعلن موقفها من مفاوضات سد النهضة");
  const days = timeline(now, [...noise, start, middle, twin, now]);
  assert.deepEqual(days.map((d) => d.stories.map((n) => n.url)), [[start.url], [days[1].stories[0].url], [now.url]]);
  assert.ok([middle.url, twin.url].includes(days[1].stories[0].url));
  assert.deepEqual(timeline(story("a", "افتتاح متحف جديد في الأقصر"), [...noise, start]), []);
});

test("tells the story even when many sources report today's part", () => {
  const noise = Array.from({ length: 300 }, (_, i) => story("abc"[i % 3], `ملف${i} موضوع${i * 7} تقرير${i * 13}`, { date: NOW - (i % 9) * DAY }));
  const past = [story("a", "بدء تجارب القطار السريع على القضبان", { date: NOW - 4 * DAY }), story("b", "القطار السريع ينهي تجارب السلامة بنجاح", { date: NOW - DAY })];
  const today = ["a", "b", "c", "d"].map((source) => story(source, "القطار السريع يبدأ أول رحلة للركاب"));
  const days = timeline(today[0], [...noise, ...past, ...today]);
  assert.deepEqual(days.map((d) => d.stories.map((n) => n.url)), [[past[0].url], [past[1].url], [today[0].url]]);
});

test("sport joins the brief only when it was chosen", () => {
  const items = [story("a", "مباراة الليلة"), story("a", "قرار جديد")];
  assert.equal(mainNews(items, { topics: ["war"] }).length, 1);
  assert.equal(mainNews(items, { topics: ["sport"] }).length, 2);
});

test("the map files match the places in the news", async () => {
  const { readFileSync } = await import("node:fs");
  const { PLACES } = await import("../public/places.js");
  const map = JSON.parse(readFileSync(new URL("../public/map.json", import.meta.url), "utf8"));
  const codes = new Set(map.countries.map(([code]) => code));
  // تايوان متضمة في الصين في ملف وجهة النظر المصرية
  assert.deepEqual([...new Set(PLACES.map((p) => p[3]))].filter((code) => !codes.has(code)), ["tw"]);
  assert.ok(map.countries.length < 256);
  assert.ok(readFileSync(new URL("../public/map.bin", import.meta.url)).readUInt32LE(0) > 3000);
});
