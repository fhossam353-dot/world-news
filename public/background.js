// بتتفتح من NewsJob كل نص ساعة والتطبيق مقفول: إشعار بالتحديث، والموجز أو خبر مهم، والويدجت
import { CATEGORIES, parseFeed, merge, decodeBytes } from "./news.js";
import { pickAlert, remember, pickBrief, briefDue, dayKey, DEFAULTS, BRIEF } from "./alerts.js";
import { collect } from "./topics.js";
import { keepWar } from "./heat.js";
import { widgetData } from "./widget.js";
import { store } from "./store.js";

const job = window.AndroidJob;
const link = (n) => `story=${encodeURIComponent(n.url)}`;

async function checkUpdate() {
  const res = await fetch("api/update", { cache: "no-store" });
  if (!res.ok) return;
  const latest = await res.json();
  if (!(latest.code > job.versionCode()) || store.get("updateTold", 0) === latest.code) return;
  store.set("updateTold", latest.code);
  job.notify("update", "في تحديث جديد لأخبار العالم", "نزّل التحديث الآن عشان التطبيق يفضل شغال معاك.", "", "", "");
}

async function fetchNews() {
  const off = store.get("off", []);
  const feeds = (await (await fetch("feeds.json")).json()).filter((f) => f.alerts && !off.includes(f.id));
  return merge(
    await Promise.all(
      feeds.map(async (feed) => {
        try {
          const res = await fetch(`api/feed?id=${feed.id}`);
          return res.ok ? parseFeed(decodeBytes(await res.arrayBuffer()), feed) : [];
        } catch {
          return [];
        }
      }),
    ),
  );
}

function sendBrief(items) {
  const stories = pickBrief(items);
  if (stories.length < 3) return false;
  store.set("briefToday", { day: dayKey(Date.now()), items: stories });
  job.notify("brief", "موجز الصبح: أهم الأخبار", stories.map((n, i) => `${i + 1}. ${n.title}`).join("\n"), "brief", "اسمع الموجز", "brief=listen");
  return true;
}

function sendAlert(items, prefs, topics) {
  const log = store.get("alertLog", {});
  const alert = pickAlert(items, prefs, log, Date.now(), topics);
  if (!alert) return;
  const { story, others } = alert;
  store.set("alertLog", remember(log, story));
  const where = others.length ? `${story.sourceName} و${others.length === 1 ? "مصدر تاني" : `${others.length} مصادر تانية`}` : story.sourceName;
  job.notify("news", story.title, where, link(story), "", "");
}

async function checkNews() {
  const prefs = { ...DEFAULTS, ...store.get("alerts", {}) };
  const brief = { ...BRIEF, ...store.get("brief", {}) };
  const topics = store.get("topics", []);
  if (!prefs.on && !brief.on && !job.hasWidget()) return;
  const items = await fetchNews();
  if (!items.length) return;
  const last = store.get("news", { at: 0, items: [] });
  store.set("news", { at: last.at, items: merge([items, last.items]).slice(0, 400) });
  store.set("topicNews", collect(topics, items, store.get("topicNews", {})));
  store.set("warNews", keepWar(items, store.get("warNews", [])));
  if (job.hasWidget()) job.setWidget(JSON.stringify(widgetData(items, (n) => n.title, CATEGORIES)));
  if (briefDue(brief, store.get("briefToday", {}).day) && sendBrief(items)) return;
  sendAlert(items, prefs, topics);
}

await Promise.allSettled([checkUpdate(), checkNews()]);
job.done();
