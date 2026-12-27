// صفحة القراءة: المقال كله بتصميم التطبيق، والإنجليزي بيتترجم فقرة فقرة، والمستخدم بيختار الخط ولون الصفحة
import { $, $$, el, icon, openSheet } from "./dom.js";
import { readArticle } from "./reader.js";
import { store } from "./store.js";
import { translation, translateText, speech, summaryOf, isTranslated } from "./native.js";

const SIZES = [18, 20, 23, 26, 30];
const PAPERS = { white: ["أبيض", "#ffffff", "#0b1220"], paper: ["ورقي", "#f6eedd", "#2a2013"], night: ["ليلي", "#090e17", "#f2f6fb"] };
const FACES = { naskh: ["نسخ", '"Noto Naskh Arabic", serif'], ui: ["بيروتي", "var(--ui)"] };
const settings = { size: 1, paper: null, face: "naskh", ...store.get("reading", {}) };

/* الشكل */
export const readingZoom = () => Math.round((SIZES[settings.size] / 20) * 100);

export function applyReading(dark) {
  document.body.dataset.paper = settings.paper ?? (dark ? "night" : "white");
  $("#story").dataset.face = settings.face;
  $("#story").style.setProperty("--read", `${SIZES[settings.size]}px`);
}

export function readingSheet(dark) {
  const change = (next) => {
    Object.assign(settings, next);
    store.set("reading", settings);
    applyReading(dark);
    readingSheet(dark);
  };
  const paper = document.body.dataset.paper;
  const letter = (by, label) => el("button", { "aria-label": label, disabled: !SIZES[settings.size + by], onclick: () => change({ size: settings.size + by }) }, "أ");
  openSheet(
    "شكل القراءة",
    el("div", { class: "letter" }, letter(-1, "صغّر الخط"), el("div", { class: "steps" }, SIZES.map((_, i) => el("i", { class: i <= settings.size ? "on" : undefined }))), letter(1, "كبّر الخط")),
    el("div", { class: "papers" }, Object.entries(PAPERS).map(([id, [name, ground, ink]]) => el("button", { "aria-pressed": String(paper === id), style: `background:${ground};color:${ink}`, onclick: () => change({ paper: id }) }, name))),
    el("div", { class: "choice" }, Object.entries(FACES).map(([id, [name, font]]) => el("button", { "aria-pressed": String(settings.face === id), style: `font-family:${font}`, onclick: () => change({ face: id }) }, name))),
  );
}

/* المقال: بيتجاب مرة واحدة، وآخر 20 مقال بيفضلوا في الذاكرة لحد ما التطبيق يتقفل */
const articles = new Map();
const isText = (b) => b.kind !== "photo";

export function articleOf(n, allowed, changed) {
  const had = articles.get(n.url);
  if (had) return had;
  const art = { state: "loading", blocks: [], lead: null, words: 0, arabic: [], open: new Set() };
  articles.set(n.url, art);
  if (articles.size > 20) articles.delete(articles.keys().next().value);
  if (!allowed) {
    Object.assign(art, { state: "failed", reason: "own" });
    return art;
  }
  readArticle(n)
    .then((found) => Object.assign(art, found, { state: "ready" }))
    .catch((e) => Object.assign(art, { state: "failed", reason: e.reason ?? "failed" }))
    .then(changed);
  return art;
}

export const retryArticle = (n) => articles.delete(n.url);

// الفقرات بتتترجم بالترتيب، وبتقف لو المستخدم خرج من المقال وتكمل لما يرجع
async function translateArticle(art, isOpen) {
  if (art.working || translation.state !== "ready" || !translation.on) return;
  art.working = true;
  for (const [i, block] of art.blocks.entries()) {
    if (!isOpen()) break;
    if (art.arabic[i] !== undefined || !block.text) continue;
    art.arabic[i] = (await translateText(block.text)) || "";
    if (isOpen()) fill(art, i);
  }
  art.working = false;
}

const dirOf = (text) => (/[\u0600-\u06ff]/.test(text) ? "rtl" : "ltr");
const wait = (lines) => el("div", { class: "wait", "aria-hidden": "true" }, Array.from({ length: lines }, () => el("i")));

function photo({ src, text }) {
  const figure = el("figure", {}, el("img", { src, alt: text, loading: "lazy", referrerpolicy: "no-referrer", onerror: () => figure.remove() }), text && el("figcaption", { dir: dirOf(text) }, text));
  return figure;
}

const KIND = { head: ["h2"], item: ["p", "li"], quote: ["blockquote", "quote"], text: ["p"] };

function paragraph(art, i, wanted) {
  const block = art.blocks[i];
  const arabic = art.arabic[i];
  if (wanted && arabic === undefined) return el("div", { "data-i": i }, wait(Math.min(4, 1 + Math.floor(block.text.length / 90))));
  const text = (wanted && arabic) || block.text;
  const [tag, kind] = KIND[block.kind];
  const node = el(tag, { class: [kind, i === art.first && "first"].filter(Boolean).join(" ") || undefined, "data-i": i, dir: dirOf(text) }, text);
  if (!wanted || !arabic) return node;
  // دوسة على الفقرة بتوري أصلها، والتحديد بصباع طويل شغال عادي
  node.addEventListener("click", () => {
    if (String(getSelection())) return;
    if (!art.open.delete(i)) art.open.add(i);
    showOrigin(art, i, node);
  });
  return node;
}

function showOrigin(art, i, node) {
  const next = node.nextElementSibling;
  const shown = next?.classList.contains("origin");
  if (art.open.has(i) && !shown) node.after(el("p", { class: "origin", dir: "ltr", lang: "en" }, art.blocks[i].text));
  if (!art.open.has(i) && shown) next.remove();
}

function fill(art, i) {
  const old = $(`#story .text [data-i="${i}"]`);
  if (old) old.replaceWith(paragraph(art, i, true));
}

let drawn = "";
export const forgetText = () => (drawn = "");

/* translated: مقال إنجليزي بنعرض ترجمته. note: سطر قبل المقال (حالة الترجمة). failed: اللي بيظهر لو المقال ممنوع أو مجاش */
export function renderText(n, art, { translated, note, failed, isOpen }) {
  const box = $("#story .text");
  box.className = "text read";
  const summary = translated ? summaryOf(n) : n.summary;
  const key = JSON.stringify([n.url, art.state, translated, note?.textContent, art.state === "ready" ? "" : [summary, isTranslated(n)]]);
  if (key !== drawn) {
    drawn = key;
    const parts = [note];
    if (art.state === "ready") {
      art.first = art.blocks.findIndex((b) => b.kind === "text");
      parts.push(art.lead && photo(art.lead), ...art.blocks.map((b, i) => (isText(b) ? paragraph(art, i, translated) : photo(b))));
    } else {
      if (summary) parts.push(el("p", { class: "first", dir: dirOf(summary) }, summary));
      parts.push(art.state === "loading" ? el("div", { role: "status", "aria-label": "بنجيب المقال" }, wait(4), wait(3), wait(4)) : failed);
    }
    box.replaceChildren(...parts.filter(Boolean));
    if (art.state === "ready" && translated) for (const i of art.open) showOrigin(art, i, $(`[data-i="${i}"]`, box));
  }
  if (art.state === "ready" && translated) translateArticle(art, isOpen);
}

/* السماع: كل فقرة لوحدها، والفقرة اللي بتتقري بتتعلم */
export function spokenText(art, arabic) {
  return art.blocks.map((b, i) => ({ i, text: isText(b) ? (arabic ? art.arabic[i] : b.text) : "" })).filter(({ text }) => text && dirOf(text) === "rtl");
}

export function markSpoken() {
  const i = speech.queue[speech.index]?.i;
  for (const node of $$("#story .now")) node.classList.remove("now");
  if (i === undefined) return;
  const node = $(`#story .text [data-i="${i}"]`);
  node?.classList.add("now");
  node?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
