const DAYS = 7;
const LIMIT = 500;

// أخبار الحروب اللي ليها مكان، من آخر 7 أيام. المواقع بتبعت آخر أخبارها بس، فبنحتفظ بالأقدم هنا
export function keepWar(items, kept = [], now = Date.now()) {
  const seen = new Map();
  for (const n of [...items.filter((x) => x.cats.includes("war") && x.place), ...kept]) {
    if (!seen.has(n.url) && n.date && now - n.date < DAYS * 864e5) seen.set(n.url, { ...n, summary: n.summary.slice(0, 200) });
  }
  return [...seen.values()].sort((a, b) => b.date - a.date).slice(0, LIMIT);
}
