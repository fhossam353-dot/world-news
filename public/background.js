// بتتفتح من NewsJob كل نص ساعة والتطبيق مقفول، وبتبعت إشعار واحد بالكتير
import { parseFeed, merge, decodeBytes } from "./news.js";
import { pickAlert, remember, DEFAULTS } from "./alerts.js";
import { store } from "./store.js";

const job = window.AndroidJob;

async function checkUpdate() {
  const res = await fetch("api/update", { cache: "no-store" });
  if (!res.ok) return;
  const latest = await res.json();
  if (!(latest.code > job.versionCode()) || store.get("updateTold", 0) === latest.code) return;
  store.set("updateTold", latest.code);
  job.notify("update", "في تحديث جديد لأخبار العالم", "نزّل التحديث الآن عشان التطبيق يفضل شغال معاك.", "");
}

async function checkNews() {
  const prefs = { ...DEFAULTS, ...store.get("alerts", {}) };
  if (!prefs.on) return;
  const off = store.get("off", []);
  const feeds = (await (await fetch("feeds.json")).json()).filter((f) => f.alerts && !off.includes(f.id));
  const lists = await Promise.all(
    feeds.map(async (feed) => {
      try {
        const res = await fetch(`api/feed?id=${feed.id}`);
        return res.ok ? parseFeed(decodeBytes(await res.arrayBuffer()), feed) : [];
      } catch {
        return [];
      }
    }),
  );
  const log = store.get("alertLog", {});
  const alert = pickAlert(merge(lists), prefs, log);
  if (!alert) return;
  const { story, others } = alert;
  store.set("alertLog", remember(log, story));
  const where = others.length ? `${story.sourceName} و${others.length === 1 ? "مصدر تاني" : `${others.length} مصادر تانية`}` : story.sourceName;
  job.notify("news", story.title, where, `story=${encodeURIComponent(story.url)}`);
}

await Promise.allSettled([checkUpdate(), checkNews()]);
job.done();
