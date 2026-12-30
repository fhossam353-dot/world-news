// كل الكلام مع تطبيق أندرويد هنا. على الويب app بيبقى undefined والمميزات دي بتختفي أو بتشتغل بالمتصفح
import { store } from "./store.js";
import { sleep } from "./pace.js";

export const app = window.AndroidApp;
const handlers = {};
export const on = (name, handler) => (handlers[name] = handler);
window.appEvent = (name, data) => handlers[name]?.(data);

/* خلاصات الأخبار: أندرويد بينزلها بره الصفحة، ولما واحدة تخلص بيقول. من غير كده المصادر البطيئة بتوقف الصور والملفات اللي جوه التطبيق */
const arrivals = new Map();
on("feed", ({ id, ok }) => arrivals.get(id)?.(ok));

export async function fetchFeed(id) {
  if (app?.getFeed) {
    const came = new Promise((resolve) => arrivals.set(id, resolve));
    app.getFeed(id);
    if (!(await Promise.race([came, sleep(40000)]))) throw new Error("feed");
  }
  const res = await fetch(`api/feed?id=${id}`, { signal: AbortSignal.timeout?.(20000) });
  if (!res.ok) throw new Error(res.status);
  return res.arrayBuffer();
}

/* الترجمة على الموبايل نفسه (ML Kit) */
const texts = store.get("translations", {});
const pending = new Map();
let nextId = 1;
// done: عدد اللي اتترجم، عشان اللي حاسب حاجة على العناوين يعرف إنها اتغيرت
export const translation = { on: store.get("translate", true), state: "off", done: 0 };

on("translator", (state) => {
  translation.state = state;
  handlers.translation?.();
});
on("translated", ({ id, text }) => {
  pending.get(id)?.(text);
  pending.delete(id);
});

export function startTranslation(mobileData = false) {
  if (!app?.startTranslator || !translation.on) return;
  if (translation.state !== "ready") translation.state = mobileData ? "downloading" : "waiting";
  app.startTranslator(mobileData);
}

export function setTranslation(value) {
  translation.on = value;
  store.set("translate", value);
  if (value) startTranslation();
}

const ask = (text) =>
  new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    app.translate(id, text);
  });

// ترجمة نص واحد، والمقال المفتوح بيستخدمها فقرة فقرة
export const translateText = (text) => (app?.translate && translation.on && translation.state === "ready" ? ask(text) : Promise.resolve(""));

const textOf = (n) => (translation.on ? (texts[n.url] ?? n.arabic) : null);
export const arabicTitle = (n) => (n.lang === "ar" ? n.title : textOf(n)?.[0] || null);
export const titleOf = (n) => arabicTitle(n) ?? n.title;
// عنوان عربي وملخصه لسه متترجمش: مبنعرضش ملخص إنجليزي تحته
export const summaryOf = (n) => (isTranslated(n) ? textOf(n)[1] || "" : n.summary);
export const isTranslated = (n) => n.lang !== "ar" && Boolean(arabicTitle(n));

let working = false;
let wake = () => {};
const urgent = []; // الخبر المفتوح قدام المستخدم: عنوانه وملخصه قبل الباقي
const tried = new Set();
const needsTitle = (n) => n.lang !== "ar" && !texts[n.url];
const needsSummary = (n) => n.lang !== "ar" && Boolean(n.summary) && !texts[n.url]?.[1] && !tried.has(n.url);

async function translateStory(n, whole) {
  if (needsTitle(n)) {
    const title = await ask(n.title);
    if (!title) return false;
    texts[n.url] = [title];
  }
  if (whole && needsSummary(n)) {
    tried.add(n.url);
    texts[n.url][1] = await ask(n.summary);
  }
  translation.done++;
  return true;
}

/** العناوين بالترتيب، وبين كل واحد والتاني راحة قد وقته، عشان الموبايل ميتقلش ويسخن. */
export async function translateAll(items, keep, onProgress) {
  if (working || translation.state !== "ready" || !translation.on) return;
  working = true;
  const queue = items.filter(needsTitle);
  let told = Date.now();
  let news = 0;
  let any = false;
  while (urgent.length || (queue.length && !document.hidden)) {
    const now = urgent.shift();
    const n = now ?? queue.shift();
    if (!needsTitle(n) && !(now && needsSummary(n))) continue;
    const start = Date.now();
    if (!(await translateStory(n, Boolean(now)))) continue;
    news++;
    any = true;
    if (now || Date.now() - told > 2500) {
      onProgress();
      told = Date.now();
      news = 0;
    }
    if (!urgent.length) await Promise.race([sleep(Math.min(500, Date.now() - start)), new Promise((done) => (wake = done))]);
  }
  working = false;
  if (!any) return;
  const urls = new Set(keep.map((n) => n.url));
  for (const url of Object.keys(texts)) if (!urls.has(url)) delete texts[url];
  store.set("translations", texts);
  if (news) onProgress();
}

export function translateFirst(...stories) {
  const wanted = stories.filter((n) => (needsTitle(n) || needsSummary(n)) && !urgent.includes(n));
  urgent.push(...wanted);
  if (wanted.length) wake();
  return wanted.length > 0;
}

/* القراءة بالصوت */
export const canSpeak = Boolean(app?.speak || window.speechSynthesis);
// waiting: دوست "اسمع" والصوت لسه بيجهز
export const speech = { queue: [], index: -1, waiting: false, error: "" };
export const voice = {
  who: store.get("voice", "man"),
  speed: store.get("speed", 1),
  state: app?.hasVoice?.() ? "ready" : app?.downloadingVoice?.() ? "downloading" : "missing",
  percent: 0,
};

function changed() {
  handlers.speaking?.();
}
on("speech", ({ state, id }) => {
  if (state === "start") Object.assign(speech, { index: Number(id), waiting: false });
  else if (state === "done" && Number(id) === speech.queue.length - 1) speech.index = -1;
  else if (state === "novoice") Object.assign(speech, { index: -1, error: "صوت الموبايل العربي مش متثبت. اختار صوت المذيع من المزيد." });
  else if (state === "failed") Object.assign(speech, { index: -1, error: "الموبايل مقدرش يقرا الأخبار." });
  changed();
});

export function speak(queue, from = 0) {
  Object.assign(speech, { queue, index: from, waiting: Boolean(app), error: "" });
  const lines = queue.slice(from).map((item, i) => ({ id: String(from + i), text: item.text }));
  if (app?.speak) app.speak(JSON.stringify(lines), voice.who, voice.speed);
  else {
    speechSynthesis.cancel();
    for (const { id, text } of lines) {
      const line = Object.assign(new SpeechSynthesisUtterance(text), { lang: "ar", rate: voice.speed });
      line.onstart = () => window.appEvent("speech", { state: "start", id });
      line.onend = () => speech.index === Number(id) && window.appEvent("speech", { state: "done", id });
      speechSynthesis.speak(line);
    }
  }
  changed();
}

export function setVoice(who) {
  voice.who = who;
  store.set("voice", who);
  changed();
}

export function setSpeed(speed) {
  voice.speed = speed;
  store.set("speed", speed);
  if (app?.setSpeed) app.setSpeed(speed);
  else if (speech.index >= 0) speak(speech.queue, speech.index);
  changed();
}

export function downloadVoice() {
  Object.assign(voice, { state: "downloading", percent: 0 });
  app.downloadVoice();
}

export function stopSpeaking() {
  speech.index = -1;
  if (app?.speak) app.stopSpeaking();
  else speechSynthesis.cancel();
  changed();
}
