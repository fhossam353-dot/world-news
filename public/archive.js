import { wordsOf, alike } from "./similar.js";

const DAY = 864e5;
const DAYS = 14;
const LIMIT = 3000;
const PER_DAY = 2;
const MOST_DAYS = 7;

const plain = (n) => (n.lang === "ar" ? n.title : null);

// المواقع بتبعت آخر أخبارها بس، فبنحتفظ بالعناوين هنا عشان نعرف نحكي القصة من أولها
export function keepStories(items, kept = [], arabic = plain, now = Date.now()) {
  const seen = new Map();
  for (const n of items) {
    if (n.cat === "sport" || !n.date || !arabic(n)) continue;
    const { url, title, date, source, sourceName, lang, cat, cats, place } = n;
    seen.set(url, { url, title, summary: n.summary.slice(0, 140), date, source, sourceName, lang, cat, cats, place, ...(lang !== "ar" && { arabic: [arabic(n), ""] }) });
  }
  for (const n of kept) if (!seen.has(n.url)) seen.set(n.url, n);
  return [...seen.values()].filter((n) => now - n.date < DAYS * DAY).sort((a, b) => b.date - a.date).slice(0, LIMIT);
}

const dayOf = (date) => new Date(date).setHours(0, 0, 0, 0);

// أخبار الأيام التانية اللي بتتكلم عن نفس الموضوع: لازم كلمتين مشتركين على الأقل وواحدة فيهم نادرة، والكلمة النادرة وزنها أعلى
export function timeline(story, archive, arabic = plain) {
  const title = arabic(story);
  const mine = title ? wordsOf(title) : new Set();
  if (mine.size < 2 || !story.date) return [];
  const rows = archive.map((n) => ({ n, title: arabic(n) ?? n.arabic?.[0] })).filter((x) => x.title && x.n.url !== story.url);
  const count = new Map([...mine].map((word) => [word, 0]));
  for (const row of rows) for (const word of mine) if (wordsOf(row.title).has(word)) count.set(word, count.get(word) + 1);
  const weight = new Map([...count].map(([word, times]) => [word, Math.log((rows.length + 2) / (times + 1))]));
  // كلمة ظهرت النهارده بس (حتى لو عند كذا مصدر) مش بتربط الأيام ببعض، فبنص وزنها
  const today = dayOf(story.date);
  const before = new Set(rows.filter((row) => dayOf(row.n.date) !== today).flatMap((row) => [...mine].filter((word) => wordsOf(row.title).has(word))));
  const all = [...weight].reduce((sum, [word, value]) => sum + (before.has(word) ? value : value / 2), 0);
  const rare = Math.max(10, rows.length * 0.04);
  const found = rows
    .map(({ n, title }) => {
      const shared = [...mine].filter((word) => wordsOf(title).has(word));
      const near = n.place && n.place.name === story.place?.name ? 0.08 : 0;
      return { n, title, shared, score: shared.reduce((sum, word) => sum + weight.get(word), 0) / all + near };
    })
    .filter(({ shared, score }) => shared.length >= 2 && score >= 0.36 && shared.some((word) => count.get(word) <= rare))
    .sort((a, b) => b.score - a.score);

  const days = new Map([[dayOf(story.date), [{ n: story, title }]]]);
  for (const row of found) {
    const day = dayOf(row.n.date);
    if (!days.has(day) && days.size >= MOST_DAYS) continue;
    const list = days.get(day) ?? [];
    const again = [...days.values()].flat().some((x) => alike(wordsOf(x.title), wordsOf(row.title)) && Math.abs(x.n.date - row.n.date) < 1.5 * DAY);
    if (list.length < PER_DAY && !again) days.set(day, [...list, row]);
  }
  if (days.size < 2) return [];
  return [...days].sort(([a], [b]) => a - b).map(([day, list]) => ({ day, stories: list.map((x) => x.n).sort((a, b) => a.date - b.date) }));
}
