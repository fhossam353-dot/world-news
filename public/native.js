// كل الكلام مع تطبيق أندرويد هنا. على الويب app بيبقى undefined والمميزات دي بتختفي أو بتشتغل بالمتصفح
import { store } from "./store.js";

export const app = window.AndroidApp;
const handlers = {};
export const on = (name, handler) => (handlers[name] = handler);
window.appEvent = (name, data) => handlers[name]?.(data);

/* الترجمة على الموبايل نفسه (ML Kit) */
const texts = store.get("translations", {});
const pending = new Map();
let nextId = 1;
export const translation = { on: store.get("translate", true), state: "off" };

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
export const summaryOf = (n) => (n.lang !== "ar" && textOf(n)?.[1]) || n.summary;
export const isTranslated = (n) => n.lang !== "ar" && Boolean(arabicTitle(n));

let working = false;
let first = null;
const needs = (n) => n.lang !== "ar" && !texts[n.url];

export async function translateAll(items, keep, onProgress) {
  if (working || translation.state !== "ready" || !translation.on) return;
  working = true;
  const queue = items.filter(needs);
  let done = 0;
  while (first || queue.length) {
    // الخبر المفتوح قدام المستخدم بيتترجم قبل الباقي
    const urgent = first;
    const n = urgent ?? queue.shift();
    first = null;
    if (!needs(n)) continue;
    const title = await ask(n.title);
    if (!title) continue;
    texts[n.url] = [title, n.summary ? (await ask(n.summary)) || "" : ""];
    done++;
    if (urgent || done % 12 === 0) onProgress();
  }
  working = false;
  if (!done) return;
  const urls = new Set(keep.map((n) => n.url));
  for (const url of Object.keys(texts)) if (!urls.has(url)) delete texts[url];
  store.set("translations", texts);
  onProgress();
}

export const translateFirst = (n) => {
  if (needs(n)) first = n;
};

/* القراءة بالصوت */
export const canSpeak = Boolean(app?.speak || window.speechSynthesis);
export const speech = { queue: [], index: -1, error: "" };

function changed() {
  handlers.speaking?.();
}
on("speech", ({ state, id }) => {
  if (state === "start") speech.index = Number(id);
  else if (state === "done" && Number(id) === speech.queue.length - 1) speech.index = -1;
  else if (state === "novoice") Object.assign(speech, { index: -1, error: "صوت العربي مش متثبت على الموبايل. ثبته من إعدادات تحويل النص لكلام." });
  else if (state === "failed") Object.assign(speech, { index: -1, error: "الموبايل مقدرش يقرا الأخبار." });
  changed();
});

export function speak(queue, from = 0) {
  Object.assign(speech, { queue, index: from, error: "" });
  const lines = queue.slice(from).map((item, i) => ({ id: String(from + i), text: item.text }));
  if (app?.speak) app.speak(JSON.stringify(lines));
  else {
    speechSynthesis.cancel();
    for (const { id, text } of lines) {
      const line = Object.assign(new SpeechSynthesisUtterance(text), { lang: "ar" });
      line.onstart = () => window.appEvent("speech", { state: "start", id });
      line.onend = () => speech.index === Number(id) && window.appEvent("speech", { state: "done", id });
      speechSynthesis.speak(line);
    }
  }
  changed();
}

export function stopSpeaking() {
  speech.index = -1;
  if (app?.speak) app.stopSpeaking();
  else speechSynthesis.cancel();
  changed();
}
