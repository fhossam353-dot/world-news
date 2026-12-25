import { norm } from "./news.js";
import { related } from "./similar.js";

export const DEFAULTS = { on: false, topics: ["war", "economy", "egypt"], places: [] };

const HOUR = 36e5;
const isUrgent = (n) => /(?<!\p{L})(عاجل|breaking)(?!\p{L})/u.test(norm(n.title));
const isWanted = (n, prefs) => n.cats.some((c) => prefs.topics.includes(c)) || prefs.places.includes(n.place?.name);

// خبر واحد في المرة: جديد، في اختيارات المستخدم، ومكتوب عليه عاجل أو نشره أكتر من مصدر
export function pickAlert(items, prefs, log, now = Date.now()) {
  const hour = new Date(now).getHours();
  if (!prefs.on || hour < 7 || now - (log.at ?? 0) < HOUR) return null;
  const told = (log.stories ?? []).map((s) => ({ ...s, source: `told:${s.source}` }));
  const best = items
    .filter((n) => n.date && now - n.date < 3 * HOUR && isWanted(n, prefs))
    .filter((n) => !told.some((s) => s.url === n.url) && related(n, told).length === 0)
    .map((story) => ({ story, others: related(story, items), urgent: isUrgent(story) }))
    .filter((x) => x.urgent || x.others.length > 0)
    .sort((a, b) => b.others.length + b.urgent - (a.others.length + a.urgent) || b.story.date - a.story.date)[0];
  return best ?? null;
}

export const remember = (log, story, now = Date.now()) => ({ at: now, stories: [story, ...(log.stories ?? [])].slice(0, 30) });
