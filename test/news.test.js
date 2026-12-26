import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseFeed, merge, select, classify, decodeBytes, norm } from "../public/news.js";
import { PLACES, ARAB, EUROPE } from "../public/places.js";
import { sourcesDoc } from "../tools/sources-doc.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const feeds = JSON.parse(read("../public/feeds.json"));
const feed = { id: "t", name: "تجربة", region: "world", lang: "ar" };
const NOW = Date.parse("2026-12-25T10:00:00Z");
const about = (title, extra = {}) => classify({ title, summary: "", source: "t", region: "world", ...extra });

const XML = `<rss><channel>
<item><title><![CDATA[هدنة جديدة &amp; مفاوضات]]></title><description>&lt;p&gt;وقف&amp;nbsp;إطلاق النار&lt;/p&gt;</description><link>https://example.com/1</link><pubDate>Fri, 25 Dec 2026 08:00:00 GMT</pubDate></item>
<item><title>خبر قديم</title><link>https://example.com/2</link><pubDate>Fri, 04 Dec 2026 08:00:00 GMT</pubDate></item>
<item><title>من المستقبل</title><link>https://example.com/3</link><pubDate>Fri, 25 Dec 2026 12:00:00 GMT</pubDate></item>
<item><title>رابط مش آمن</title><link>javascript:alert(1)</link></item>
</channel></rss>`;

test("reads items, cleans text, drops old and unsafe ones", () => {
  const items = parseFeed(XML, feed, NOW);
  assert.deepEqual(items.map((n) => n.title), ["هدنة جديدة & مفاوضات", "من المستقبل"]);
  assert.equal(items[0].summary, "وقف إطلاق النار");
  assert.equal(items[1].date, NOW);
});

test("reads RDF items with dc:date", () => {
  const xml = `<rdf:RDF><item rdf:about="x"><title>خبر</title><link>https://example.com/r</link><dc:date>2026-12-25T09:00:00Z</dc:date></item></rdf:RDF>`;
  assert.equal(parseFeed(xml, feed, NOW)[0].date, Date.parse("2026-12-25T09:00:00Z"));
});

test("finds the place", () => {
  assert.equal(about("وزير الخارجية يصل للقاهرة").place.name, "القاهرة");
  assert.equal(about("زلزال يضرب اليابان").place.name, "اليابان");
  assert.equal(about("Talks open in Geneva").place.name, "سويسرا");
  assert.equal(about("Trump signs new order").place.name, "واشنطن");
  assert.equal(about("مواقيت الصلاة وموعد أذان المغرب").place, null);
  assert.equal(about("مصرع شخص في حادث").place, null);
  assert.equal(about("Tell us what you think").place, null);
  assert.equal(about("جنوب السودان يعلن موعد الانتخابات").place.name, "جنوب السودان");
  assert.equal(about("غينيا بيساو تستعد للانتخابات").place.name, "غينيا بيساو");
  assert.equal(about("Papua New Guinea quake").place.name, "بابوا غينيا الجديدة");
  assert.equal(about("حريق في ولاية جورجيا").place.name, "ولاية جورجيا");
  assert.equal(about("مدرسة بنين جديدة").place, null);
});

test("places are unique, normalized and on the map", () => {
  assert.equal(new Set(PLACES.map((p) => p[0])).size, PLACES.length);
  for (const [name, lon, lat, country, list] of PLACES) {
    assert.ok(Math.abs(lon) <= 180 && Math.abs(lat) <= 90 && country, name);
    assert.equal(norm(list), list, name);
    for (const word of list.split("|")) assert.equal(about(word).place?.name, name, word);
  }
  const known = new Set(PLACES.map((p) => p[3]));
  for (const code of [...ARAB, ...EUROPE]) assert.ok(known.has(code), code);
});

test("sorts stories into sections", () => {
  assert.deepEqual(about("غارات جديدة على المدينة").cats, ["war", "world"]);
  assert.equal(about("ارتفاع أسعار الذهب").cat, "economy");
  assert.equal(about("Oil prices slide").cat, "economy");
  assert.equal(about("هجوم الفريق في المباراة").cat, "sport");
  assert.deepEqual(about("قرار جديد", { region: "egypt" }).cats, ["egypt"]);
  assert.deepEqual(about("Missile strike", { region: "us" }).cats, ["war", "us"]);
  assert.equal(about("مجلس الوزراء العراقي يجتمع في بغداد", { region: "egypt" }).cat, "arab");
  assert.equal(about("Voters head to the polls in Portugal", { region: "us" }).cat, "europe");
  assert.equal(about("فيضانات في نيبال").cat, "world");
});

test("keeps sport apart without taking other news", () => {
  assert.deepEqual(about("قمة الأهلي والزمالك في الدوري الممتاز", { region: "egypt" }).cats, ["sport"]);
  assert.deepEqual(about("Liverpool win in the Premier League").cats, ["sport"]);
  assert.deepEqual(about("أي عنوان من موقع رياضي", { region: "sport" }).cats, ["sport"]);
  assert.deepEqual(about("البنك الأهلي يعلن سعر الفائدة", { region: "egypt" }).cats, ["economy", "egypt"]);
  assert.deepEqual(about("غارة على المستشفى الأهلي في غزة").cats, ["war", "arab"]);
  assert.equal(about("الاجتماع الدوري لمجلس الوزراء", { region: "egypt" }).cat, "egypt");
  assert.equal(about("حريق في حي الزمالك", { region: "egypt" }).cat, "egypt");
  assert.equal(about("الرئيس المنتخب يؤدي اليمين").cat, "world");
});

test("merges without repeats, newest first, and searches loosely", () => {
  const items = parseFeed(XML, feed, NOW);
  assert.equal(merge([items, items]).length, 2);
  assert.equal(merge([items])[0].title, "من المستقبل");
  assert.equal(select(items, "all", "هدنه").length, 1);
  assert.equal(select(items, "war").length, 1);
});

test("honours the declared encoding", () => {
  const head = Buffer.from('<?xml version="1.0" encoding="windows-1256"?>');
  assert.ok(decodeBytes(new Uint8Array(Buffer.concat([head, Buffer.from([0xe3, 0xd5, 0xd1])])).buffer).endsWith("مصر"));
});

test("sources are complete, unique, secure and documented", () => {
  assert.equal(new Set(feeds.map((f) => f.id)).size, feeds.length);
  for (const f of feeds) {
    assert.match(f.url, /^https:\/\//);
    for (const key of ["name", "about", "site"]) assert.ok(f[key], `${f.id}.${key}`);
    assert.ok(["us", "egypt", "world", "sport"].includes(f.region));
    assert.ok(["ar", "en"].includes(f.lang));
  }
  assert.equal(read("../SOURCES.md"), sourcesDoc(feeds), "شغل: npm run docs");
});
