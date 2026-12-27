import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { polish, decodePage, wordsIn } from "../public/reader.js";
import { ago, stories, readingTime } from "../public/time.js";
import { PLACES } from "../public/places.js";
import { allowed } from "../api/article.js";

const text = (t, kind = "text") => ({ kind, text: t });
const photo = (src) => ({ kind: "photo", src, text: "" });

test("keeps the article and drops what is around it", () => {
  const { lead, blocks } = polish(
    [
      text("القاهرة تستضيف مؤتمراً دولياً"),
      text("نشر في: 27 ديسمبر 2026"),
      photo("https://a.com/1.jpg?w=900"),
      text("بدأ المؤتمر أعماله اليوم."),
      photo("https://a.com/1.jpg?w=300"),
      text("اقرأ أيضًا: خبر تاني"),
      text("عنوان فاضي", "head"),
      text("عنوان", "head"),
      text("تابع الوزير أعمال تطوير قناة السويس."),
      text("بدأ المؤتمر أعماله اليوم."),
      text("***"),
      text("تابعوا آخر الأخبار على جوجل نيوز"),
      text("آخر عنوان", "head"),
    ],
    { title: "القاهرة تستضيف مؤتمراً دولياً", photo: "https://a.com/og.jpg" },
  );
  assert.equal(lead.src, "https://a.com/1.jpg?w=900");
  assert.deepEqual(blocks.map((b) => b.text), ["بدأ المؤتمر أعماله اليوم.", "عنوان", "تابع الوزير أعمال تطوير قناة السويس."]);
});

test("uses the page's own picture when the article has none on top", () => {
  assert.equal(polish([text("كلام")], { photo: "https://a.com/og.jpg" }).lead.src, "https://a.com/og.jpg");
  assert.equal(polish([text("كلام")]).lead, null);
});

test("reads pages in their own encoding", () => {
  const head = [...'<meta http-equiv="Content-Type" content="text/html; charset=windows-1256">'].map((c) => c.charCodeAt(0));
  assert.ok(decodePage(new Uint8Array([...head, 0xe3, 0xd5, 0xd1]).buffer).endsWith("مصر"));
  assert.ok(decodePage(new TextEncoder().encode("<p>مصر").buffer).endsWith("مصر"));
});

test("says times and counts the Egyptian way", () => {
  const now = new Date(2026, 11, 27, 20, 0).getTime();
  const at = (minutes) => ago(now - minutes * 6e4, now);
  assert.deepEqual([0, 1, 2, 5, 11, 59, 60, 125, 240, 700].map(at), ["دلوقتي", "من دقيقة", "من دقيقتين", "من 5 دقايق", "من 11 دقيقة", "من 59 دقيقة", "من ساعة", "من ساعتين", "من 4 ساعات", "من 11 ساعة"]);
  assert.equal(at(26 * 60), "امبارح");
  assert.deepEqual([1, 2, 7, 12].map(stories), ["خبر واحد", "خبرين", "7 أخبار", "12 خبر"]);
  assert.equal(readingTime(wordsIn("كلمة ".repeat(540))), "قراية 3 دقايق");
});

test("every country in the news has its picture", () => {
  const { countries } = JSON.parse(readFileSync(new URL("../public/map.json", import.meta.url), "utf8"));
  const codes = new Set(countries.map(([code]) => code));
  for (const [name, , , code] of PLACES) if (codes.has(code)) assert.ok(existsSync(new URL(`../public/places/${code}.webp`, import.meta.url)), `${name}: ${code}`);
});

test("the web version only opens pages of our sources", () => {
  for (const link of ["https://www.bbc.com/arabic/1", "https://www.shorouknews.com/news/view.aspx?id=1", "https://arabic.cnn.com/x"]) assert.ok(allowed(link), link);
  for (const link of ["http://www.bbc.com/news/1", "https://evil.co.uk/", "https://localhost/", "https://169.254.169.254/", "https://bbc.co.uk.evil.com/", "https://bbc.com:8443/", "file:///etc/passwd", undefined]) assert.ok(!allowed(link), String(link));
});

test("no page from outside can run code next to the app", () => {
  const reading = readFileSync(new URL("../public/reading.js", import.meta.url), "utf8") + readFileSync(new URL("../public/reader.js", import.meta.url), "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(reading));
});
