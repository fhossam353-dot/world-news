import { FEEDS, CATEGORIES } from "./feeds.js";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });

function field(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  const raw = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  return decode(raw).replace(/<[^>]*>/g, "").trim();
}

export function parseRss(xml, source) {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [])
    .map((item) => ({
      title: field(item, "title"),
      summary: field(item, "description"),
      url: field(item, "link"),
      date: Date.parse(field(item, "pubDate")) || 0,
      source,
    }))
    .filter((n) => n.title && /^https?:\/\//i.test(n.url));
}

export function filterNews(items, category, query) {
  const words = Object.hasOwn(CATEGORIES, category) ? CATEGORIES[category] : null;
  const q = (query ?? "").trim();
  return items.filter((n) => {
    const text = `${n.title} ${n.summary}`;
    return (!words || words.some((w) => text.includes(w))) && (!q || text.includes(q));
  });
}

export async function getNews({ category, query } = {}, fetcher = fetch) {
  const results = await Promise.allSettled(
    FEEDS.map(async ({ source, url }) => {
      const res = await fetcher(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`${source}: ${res.status}`);
      return parseRss(await res.text(), source);
    }),
  );
  const items = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const failed = FEEDS.filter((_, i) => results[i].status === "rejected").map((f) => f.source);
  items.sort((a, b) => b.date - a.date);
  return { items: filterNews(items, category, query).slice(0, 40), failed };
}
