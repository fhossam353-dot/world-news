import { norm } from "./news.js";
import { related, relatedIn } from "./similar.js";
import { topicTest } from "./topics.js";

export const DEFAULTS = { on: false, topics: ["war", "economy", "egypt"], places: [] };

const HOUR = 36e5;
const isUrgent = (n) => /(?<!\p{L})(عاجل|breaking)(?!\p{L})/u.test(norm(n.title));
export const isWanted = (n, prefs, follows) => n.cats.some((c) => prefs.topics.includes(c)) || prefs.places.includes(n.place?.name) || follows.some((test) => test(n));

// خبر واحد في المرة: جديد، في اختيارات المستخدم، ومكتوب عليه عاجل أو نشره أكتر من مصدر
export function pickAlert(items, prefs, log, now = Date.now(), followed = []) {
  const hour = new Date(now).getHours();
  if (!prefs.on || hour < 7 || now - (log.at ?? 0) < HOUR) return null;
  const follows = followed.map(topicTest);
  const told = (log.stories ?? []).map((s) => ({ ...s, source: `told:${s.source}` }));
  const best = items
    .filter((n) => n.date && now - n.date < 3 * HOUR && isWanted(n, prefs, follows))
    .filter((n) => !told.some((s) => s.url === n.url) && related(n, told).length === 0)
    .map((story) => ({ story, others: related(story, items), urgent: isUrgent(story) }))
    .filter((x) => x.urgent || x.others.length > 0)
    .sort((a, b) => b.others.length + b.urgent - (a.others.length + a.urgent) || b.story.date - a.story.date)[0];
  return best ?? null;
}

export const remember = (log, story, now = Date.now()) => ({ at: now, stories: [story, ...(log.stories ?? [])].slice(0, 30) });

/* الموجز: أهم 5 أخبار، والأهم هو اللي نشره مصادر أكتر */
export const BRIEF = { on: false, hour: 8 };
export const dayKey = (now) => new Date(now).toDateString();

export function briefDue(prefs, lastDay, now = Date.now()) {
  const hour = new Date(now).getHours();
  return prefs.on && hour >= prefs.hour && hour < prefs.hour + 5 && lastDay !== dayKey(now);
}

// الرياضة بتدخل الموجز والويدجت لو المستخدم مختارها بس
export const mainNews = (items, prefs) => (prefs.topics.includes("sport") ? items : items.filter((n) => n.cat !== "sport"));

export function pickBrief(items, arabic, now = Date.now(), size = 5) {
  const recent = items.filter((n) => n.date && now - n.date < 18 * HOUR).slice(0, 250);
  const same = relatedIn(recent, arabic);
  const ranked = recent
    .map((story) => ({ story, weight: same(story).length }))
    .sort((a, b) => b.weight - a.weight || b.story.date - a.story.date);
  const picked = [];
  for (const { story } of ranked) {
    if (picked.length === size) break;
    const again = picked.some((p) => related(story, [{ ...p, source: `brief:${p.source}` }], arabic).length);
    if (!again) picked.push(story);
  }
  return picked;
}
