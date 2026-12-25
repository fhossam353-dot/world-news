import { CATEGORIES, parseFeed, merge, select, decodeBytes } from "./news.js";
import { Globe } from "./globe.js";
import { SCENES } from "./scenes.js";
import { PLACES } from "./places.js";
import { store } from "./store.js";
import { related } from "./similar.js";
import { DEFAULTS } from "./alerts.js";
import { shareCard } from "./sharecard.js";
import {
  app, on, translation, startTranslation, setTranslation, translateAll, translateFirst, arabicTitle, titleOf, summaryOf, isTranslated,
  canSpeak, speech, speak, stopSpeaking,
} from "./native.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ICONS = {
  search: "M18 11a7 7 0 1 1-14 0a7 7 0 1 1 14 0M20 20l-4-4",
  refresh: "M20 11a8 8 0 1 0-2.300 6.300M20 4v7h-7",
  theme: "M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z",
  share: "M12 15V3M8 7l4-4l4 4M5 12v8h14v-8",
  back: "M5 12h14M13 6l6 6l-6 6",
  next: "M19 12H5M11 6l-6 6l6 6",
  globe: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
  cards: "M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M9 15h6",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  saved: "M7 4h10a1 1 0 0 1 1 1v15l-6-4l-6 4V5a1 1 0 0 1 1-1",
  more: "M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4",
  listen: "M4 10v4h3l5 4V6l-5 4zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11",
  image: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M4 16l5-5l4 4l3-3l4 4M15 8.500v.01",
  stop: "M7 7h10v10H7z",
};
const TABS = { globe: "الكرة", cards: "كروت", list: "القايمة", saved: "المحفوظ", more: "المزيد" };
const REGIONS = { us: "أخبار أمريكية", egypt: "أخبار مصرية", world: "أخبار عربية وعالمية" };
const FILTERS = ["all", "war", "economy", "egypt", "arab", "europe", "us", "world"];

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key === "onclick") node.addEventListener("click", value);
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

const last = store.get("news", { at: 0, items: [] });
const state = {
  feeds: [],
  items: last.items,
  at: last.at,
  health: store.get("health", {}),
  off: store.get("off", []),
  cat: "all",
  query: "",
  picked: null,
  card: null,
  loading: false,
  failed: false,
  open: null,
  original: false,
  saved: store.get("saved", []),
  alerts: { ...DEFAULTS, ...store.get("alerts", {}) },
  alertsBlocked: false,
};

/* الوقت والنصوص */
const clock = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const day = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });
const short = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long" });
const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);

function when(date) {
  if (!date) return "";
  const days = Math.round((dayStart(Date.now()) - dayStart(date)) / 864e5);
  if (days < 1) return clock.format(date);
  return days === 1 ? "امبارح" : short.format(date);
}
const join = (...parts) => parts.filter(Boolean).join("، ");
const origin = (n) => join(n.place?.name, n.sourceName);
const storyLink = (n) => `#story=${encodeURIComponent(n.url)}`;
const others = (n) => related(n, active(state.items), arabicTitle);
const findStory = (url) => [state.items, state.saved, store.get("alertLog", {}).stories ?? []].flat().find((n) => n.url === url) ?? (state.open?.url === url ? state.open : null);
const active = (items) => items.filter((n) => !state.off.includes(n.source));
// أول خبر ظاهر بيبقى عربي لو فيه واحد من أحدث الأخبار
const headline = (items) => items.slice(0, 15).find(arabicTitle) ?? items[0];
function visible(query = "") {
  const all = active(state.items);
  const found = select(all, state.cat, query);
  if (!query) return found;
  const translated = select(all.filter(isTranslated).map((n) => ({ ...n, title: titleOf(n), summary: summaryOf(n), url: n.url })), state.cat, query);
  const urls = new Set([...found, ...translated].map((n) => n.url));
  return all.filter((n) => urls.has(n.url));
}

/* التحميل */
async function load() {
  if (state.loading) return;
  state.loading = true;
  document.body.classList.add("busy");
  render();
  const fresh = [];
  const feeds = state.feeds.filter((f) => !state.off.includes(f.id));
  let shown = state.items.length > 0;
  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const res = await fetch(`api/feed?id=${feed.id}`, { signal: AbortSignal.timeout?.(20000) });
        if (!res.ok) throw new Error(res.status);
        const items = parseFeed(decodeBytes(await res.arrayBuffer()), feed);
        fresh.push(items);
        state.health[feed.id] = items.length;
        if (!shown && fresh.flat().length > 15) {
          shown = true;
          state.items = merge(fresh);
          render();
        }
      } catch {
        state.health[feed.id] = -1;
      }
    }),
  );
  const items = merge(fresh);
  state.failed = items.length === 0;
  if (items.length) {
    // المصدر اللي وقع المرة دي بنسيب أخباره القديمة
    const kept = state.items.filter((n) => state.health[n.source] === -1 && Date.now() - n.date < 2 * 864e5);
    state.items = merge([...fresh, kept]);
    state.at = Date.now();
    store.set("news", { at: state.at, items: state.items.slice(0, 300) });
  }
  store.set("health", state.health);
  state.loading = false;
  document.body.classList.remove("busy");
  console.info(`news: ${state.items.length} items, ${feeds.filter((f) => state.health[f.id] > 0).length}/${feeds.length} sources`);
  render();
  translate();
}

const translate = () => translateAll(active(state.items).slice(0, 200), [...state.items, ...state.saved], refresh);

// بيحدث الشاشة من غير ما يقطع على المستخدم وهو بيقرا
function refresh() {
  if (!document.hidden) render();
}

function statusText(count) {
  if (state.loading && !state.items.length) return `بنجيب الأخبار من ${state.feeds.length - state.off.length} مصدر...`;
  if (state.failed && state.items.length) return `مفيش اتصال. دي آخر أخبار محفوظة، الساعة ${when(state.at)}.`;
  if (state.failed) return "معرفناش نجيب الأخبار. اتأكد من النت ودوس تحديث.";
  if (!count) return state.query ? "مفيش خبر بالكلمة دي." : "مفيش أخبار في القسم ده دلوقتي.";
  return "";
}

/* الأقسام */
const isDark = () => document.documentElement.dataset.theme === "dark";
const toneOf = (cat) => (cat === "all" && isDark() ? "#24405f" : CATEGORIES[cat].tone);

let chipScroll = 0;
document.addEventListener("scroll", (e) => e.target.matches?.(".sections") && (chipScroll = e.target.scrollLeft), true);

function chips(root, colored) {
  root.classList.add("sections");
  requestAnimationFrame(() => {
    root.scrollLeft = chipScroll;
    const box = root.getBoundingClientRect();
    const chip = root.querySelector('[aria-pressed="true"]').getBoundingClientRect();
    if (chip.left < box.left) root.scrollLeft += chip.left - box.left - 24;
    else if (chip.right > box.right) root.scrollLeft += chip.right - box.right + 24;
  });
  root.replaceChildren(
    ...FILTERS.map((id) =>
      el(
        "button",
        {
          "aria-pressed": String(state.cat === id),
          style: colored && state.cat === id ? `background:${toneOf(id)};color:#fff` : undefined,
          onclick: () => {
            state.cat = id;
            state.picked = state.card = null;
            render();
          },
        },
        CATEGORIES[id].name,
      ),
    ),
  );
}

/* الكرة الأرضية */
const globe = new Globe($("#globe canvas"), (name) => {
  const story = visible().find((n) => n.place?.name === name);
  if (!story) return;
  state.picked = story.url;
  renderGlobe();
  $("#globe .picked")?.scrollIntoView({ block: "nearest" });
});

function spotsOf(items) {
  const spots = new Map();
  for (const n of items) {
    if (!n.place) continue;
    const spot = spots.get(n.place.name);
    if (spot) spot.count++;
    else spots.set(n.place.name, { ...n.place, cat: n.cat, count: 1 });
  }
  return [...spots.values()];
}

function renderGlobe() {
  const all = visible();
  const lead = headline(all.filter((n) => n.place)) ?? all[0];
  const picked = all.find((n) => n.url === state.picked) ?? lead;
  const items = [...new Set([lead, ...all.slice(0, 80), picked])].filter(Boolean);
  chips($("#globe .chips"));
  $("#globe .status").textContent = statusText(items.length);
  $("#globe .invite").hidden = !(app?.enableAlerts && items.length && !state.alerts.on && !store.get("invited", false));
  $("#globe .rows").replaceChildren(
    ...items.map((n) => {
      const color = CATEGORIES[n.cat].bright;
      if (n === picked) {
        return el(
          "a",
          { class: "picked", href: storyLink(n), style: `background:${color}` },
          el("span", { class: "line" }, el("span", {}, origin(n)), el("time", {}, when(n.date))),
          el("span", { class: "title", dir: "auto" }, titleOf(n)),
          el("span", { class: "go" }, "افتح الخبر", icon("next")),
        );
      }
      return el(
        "button",
        {
          class: "spot",
          onclick: () => {
            state.picked = n.url;
            renderGlobe();
          },
        },
        el("span", { class: "dot", style: n.place ? `background:${color}` : `border:2px solid ${color}` }),
        el("span", {}, el("span", { class: "meta" }, origin(n)), el("span", { class: "title", dir: "auto" }, titleOf(n))),
        el("time", { class: "meta" }, when(n.date)),
      );
    }),
  );
  const spots = spotsOf(all);
  if (JSON.stringify(spots) !== JSON.stringify(globe.spots)) globe.setSpots(spots);
  if (globe.selected !== (picked?.place?.name ?? null)) globe.focus(picked?.place?.name ?? null);
}

/* الكروت */
function step(by) {
  const items = visible();
  const i = Math.max(0, items.findIndex((n) => n.url === state.card));
  const next = items[i + by];
  if (!next) return;
  state.card = next.url;
  renderCards();
}

function renderCards() {
  const root = $("#cards");
  const items = visible();
  const i = Math.max(0, items.findIndex((n) => n.url === state.card));
  const n = items[i];
  const scene = SCENES[n?.cat ?? (state.cat === "all" ? "world" : state.cat)];
  document.body.style.setProperty("--ground", scene.ground);
  root.style.background = scene.ground;
  const art = el("div", { class: "art", style: `color:${scene.top}` });
  art.innerHTML = scene.art;
  const filter = el("nav", { class: "chips", "aria-label": "الأقسام" });
  chips(filter);
  art.append(
    el("header", { class: "bar" }, el("h1", {}, "أخبار العالم"), el("div", { class: "count" }, n ? `${i + 1} من ${items.length}` : "")),
    el("div", { class: "progress" }, el("i", { style: `width:${n ? ((i + 1) / items.length) * 100 : 0}%` })),
    filter,
  );
  const text = n
    ? el(
        "div",
        { class: "text" },
        el("span", { class: "tag", style: `background:${scene.accent};color:#14100c` }, CATEGORIES[n.cat].name),
        el("h2", { dir: "auto", class: titleOf(n).length > 85 ? "long" : undefined }, titleOf(n)),
        summaryOf(n) && el("p", { dir: "auto" }, summaryOf(n)),
        el("div", { class: "from" }, join(origin(n), when(n.date))),
        el(
          "div",
          { class: "actions" },
          el("button", { "aria-label": "الخبر اللي قبله", disabled: i === 0, onclick: () => step(-1) }, icon("back")),
          el("a", { href: storyLink(n) }, "اقرا الخبر"),
          el("button", { "aria-label": "الخبر اللي بعده", disabled: i === items.length - 1, onclick: () => step(1) }, icon("next")),
        ),
      )
    : el("div", { class: "text" }, el("p", { role: "status" }, statusText(0)));
  root.replaceChildren(art, text);
}

let swipe = null;
$("#cards").addEventListener("pointerdown", (e) => (swipe = { x: e.clientX, y: e.clientY }));
$("#cards").addEventListener("pointerup", (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(e.clientY - swipe.y)) step(dx > 0 ? 1 : -1);
  swipe = null;
});

/* القايمة */
function row(n) {
  const { name, tone, bright } = CATEGORIES[n.cat];
  const color = isDark() ? bright : tone;
  const count = others(n).length + 1;
  return el(
    "a",
    { class: "item", href: storyLink(n) },
    el("time", {}, when(n.date)),
    el("span", { class: "rail" }, el("i", { style: `background:${color}` })),
    el(
      "span",
      { class: "what" },
      el("span", { class: "title", dir: "auto" }, titleOf(n)),
      el("span", { class: "meta" }, el("b", { style: `color:${color}` }, name), `، ${origin(n)}`, isTranslated(n) && "، مترجم", count > 1 && `، ${count === 2 ? "مصدرين" : `${count} مصادر`}`),
    ),
  );
}

function renderList() {
  const items = visible(state.query);
  const { heading } = CATEGORIES[state.cat];
  const lead = state.query ? null : headline(items);
  $("#list .top").style.background = toneOf(state.cat);
  $("#list .lead").replaceChildren(
    ...(lead
      ? [
          el(
            "a",
            { href: storyLink(lead) },
            el("span", { class: "tag", style: `color:${CATEGORIES[lead.cat].tone}` }, CATEGORIES[lead.cat].name),
            el("span", { class: "title", dir: "auto" }, titleOf(lead)),
            el("span", { class: "from" }, join(origin(lead), when(lead.date))),
          ),
        ]
      : []),
  );
  chips($("#list > .chips"), true);
  $("#list h2").textContent = state.query ? "نتايج البحث" : heading;
  $("#list .status").textContent = statusText(items.length);
  $("#list .rows").replaceChildren(...items.filter((n) => n !== lead).slice(0, 100).map(row));
}

/* صفحة الخبر */
function renderStory(url) {
  const n = findStory(url);
  if (!n) return location.replace("#list");
  const reopened = state.open?.url === url;
  if (!reopened) state.original = false;
  state.open = n;
  if (!reopened && n.lang !== "ar" && translation.on) {
    if (translation.state !== "ready") startTranslation();
    translateFirst(n);
    translate();
  }
  const { name, tone } = CATEGORIES[n.cat];
  const same = others(n);
  const also = active(state.items).filter((x) => x.url !== n.url && x.cat === n.cat && !same.includes(x)).slice(0, 4);
  const isSaved = state.saved.some((x) => x.url === n.url);
  const translated = isTranslated(n) && !state.original;
  const english = n.lang !== "ar";
  // جوه التطبيق المقال بيتفتح في ArticleView، وعلى الويب في تبويب جديد
  const read = (label, arabic, kind) =>
    app?.openArticle
      ? el("button", { class: kind, onclick: () => app.openArticle(n.url, english, arabic) }, label)
      : el("a", { class: kind, href: arabic ? `https://translate.google.com/translate?sl=en&tl=ar&u=${encodeURIComponent(n.url)}` : n.url, target: "_blank", rel: "noopener noreferrer" }, label);
  const root = $("#story");
  const tool = (id, label, onclick, pressed) => el("button", { class: "round", "aria-label": label, "aria-pressed": pressed, onclick }, icon(id));
  root.replaceChildren(
    el(
      "div",
      { class: "top", style: `background:${tone}` },
      el(
        "div",
        { class: "bar" },
        tool("back", "رجوع", () => (history.length > 1 ? history.back() : location.replace("#list"))),
        el(
          "div",
          { class: "tools" },
          canSpeak && (!english || translated) && tool("listen", "اسمع الخبر", () => speak([{ title: titleOf(n), text: `${titleOf(n)}. ${summaryOf(n)}` }])),
          tool("saved", isSaved ? "شيل من المحفوظ" : "احفظ الخبر", () => toggleSaved(n), String(isSaved)),
          tool("image", "شارك الخبر صورة", () => shareImage(n)),
          tool("share", "شارك رابط الخبر", () => share(n)),
        ),
      ),
      el("span", { class: "tag", style: `color:${tone}` }, name),
      el("h1", { dir: "auto" }, translated ? titleOf(n) : n.title),
      el("span", { class: "from" }, join(origin(n), n.date && day.format(n.date), n.date && `الساعة ${clock.format(n.date)}`)),
    ),
    el(
      "div",
      { class: "body" },
      english && !isTranslated(n) && translationNote(n),
      el("p", { class: "summary", dir: "auto" }, (translated ? summaryOf(n) : n.summary) || "المصدر مبعتش ملخص للخبر ده. افتحه من الزرار اللي تحت."),
      english && isTranslated(n) && translationNote(n),
      same.length > 0 &&
        el(
          "section",
          { class: "compare" },
          el("h2", {}, "نفس الخبر عند مصادر تانية"),
          same.map((x) =>
            el(
              "a",
              { href: storyLink(x) },
              el("b", {}, x.sourceName),
              el("span", { class: "title", dir: "auto" }, titleOf(x)),
              summaryOf(x) && el("span", { class: "said", dir: "auto" }, summaryOf(x)),
            ),
          ),
        ),
      also.length > 0 &&
        el(
          "section",
          {},
          el("h2", {}, "أخبار تانية في نفس القسم"),
          also.map((x) => el("a", { class: "also", href: storyLink(x) }, el("time", { class: "meta" }, when(x.date)), el("span", { class: "title", dir: "auto" }, titleOf(x)))),
        ),
    ),
    el(
      "div",
      { class: "foot" },
      english && read("اقرا المقال كله بالعربي", true, "wide"),
      read(english ? "المقال الأصلي" : "اقرا الخبر كامل", false, english ? "wide second" : "wide"),
    ),
  );
  if (!reopened) root.scrollTop = 0;
}

function translationNote(n) {
  if (isTranslated(n)) {
    return el(
      "p",
      { class: "note" },
      "الترجمة من Google Translate وممكن تغلط. ",
      el("button", { class: "link", onclick: () => ((state.original = !state.original), render()) }, state.original ? "ارجع للترجمة" : "شوف الأصل"),
    );
  }
  if (!app?.startTranslator) return null;
  if (!translation.on) return el("p", { class: "note box" }, "الترجمة مقفولة. ", el("button", { class: "link", onclick: translateNow }, "شغّلها"));
  if (translation.state === "ready") return el("p", { class: "note box" }, "بنترجم الخبر للعربي...");
  if (translation.state === "downloading") return el("p", { class: "note box" }, "بننزّل ملف الترجمة، حوالي 30 ميجا مرة واحدة. الخبر هيتترجم لوحده لما يخلص.");
  return el("div", { class: "note box" }, el("p", {}, "الترجمة محتاجة ملف حوالي 30 ميجا بينزل مرة واحدة."), el("button", { class: "wide", onclick: translateNow }, "نزّله وترجم الخبر"));
}

function translateNow() {
  if (!translation.on) setTranslation(true);
  startTranslation(true);
  render();
}

function toggleSaved(n) {
  const has = state.saved.some((x) => x.url === n.url);
  const copy = isTranslated(n) ? { ...n, arabic: [titleOf(n), summaryOf(n)] } : n;
  state.saved = has ? state.saved.filter((x) => x.url !== n.url) : [copy, ...state.saved].slice(0, 300);
  store.set("saved", state.saved);
  render();
}

async function share(n) {
  if (app) return app.share(titleOf(n), n.url);
  try {
    if (navigator.share) await navigator.share({ title: titleOf(n), url: n.url });
    else await navigator.clipboard.writeText(n.url);
  } catch {
    /* المستخدم قفل نافذة المشاركة */
  }
}

async function shareImage(n) {
  const title = titleOf(n);
  const data = await shareCard({ title, source: n.sourceName, cat: n.cat, rtl: /[\u0600-\u06ff]/.test(title) });
  if (app?.shareImage) return app.shareImage(data.slice(data.indexOf(",") + 1), `${title}\n${n.url}\n\nمن تطبيق أخبار العالم`);
  el("a", { href: data, download: "news.jpg" }).click();
}

/* المحفوظ */
function renderSaved() {
  $("#saved").replaceChildren(
    el("h1", {}, "المحفوظ"),
    state.saved.length
      ? el("div", { class: "rows" }, state.saved.map(row))
      : el("p", { class: "status" }, "لسه محفظتش حاجة. افتح أي خبر ودوس علامة الحفظ فوق، وهتلاقيه هنا حتى من غير نت."),
  );
}

/* السماع */
function listen() {
  if (speech.index >= 0) return stopSpeaking();
  const items = (route().view === "list" ? visible(state.query) : visible()).filter(arabicTitle).slice(0, 15);
  if (items.length) speak(items.map((n) => ({ title: titleOf(n), text: `${n.sourceName}. ${titleOf(n)}.` })));
}

function renderPlayer() {
  const item = speech.queue[speech.index];
  $("#player").hidden = !item && !speech.error;
  $("#player p").textContent = item ? item.title : speech.error;
  $("#player [data-play=next]").hidden = !item || speech.index >= speech.queue.length - 1;
}
on("speaking", renderPlayer);

/* المزيد */
function setAlerts(change) {
  Object.assign(state.alerts, change);
  store.set("alerts", state.alerts);
  app?.scheduleAlerts?.(state.alerts.on);
  render();
}

function askForAlerts() {
  store.set("invited", true);
  state.alertsBlocked = false;
  app.enableAlerts();
}
on("alerts", (allowed) => {
  state.alertsBlocked = !allowed;
  setAlerts({ on: allowed });
});

const setting = (title, text, on, onclick) =>
  el(
    "div",
    { class: "source" },
    el("div", {}, el("div", { class: "name" }, title), text && el("div", { class: "meta" }, text)),
    el("button", { class: "switch", role: "switch", "aria-checked": String(on), "aria-label": title, onclick }),
  );

function alertOptions() {
  const { topics, places } = state.alerts;
  const flip = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const picker = el(
    "select",
    { "aria-label": "ضيف بلد" },
    el("option", { value: "" }, "ضيف بلد أو مدينة..."),
    PLACES.map(([name]) => name).filter((name) => !places.includes(name)).sort((a, b) => a.localeCompare(b, "ar")).map((name) => el("option", { value: name }, name)),
  );
  picker.addEventListener("change", () => picker.value && setAlerts({ places: [...places, picker.value] }));
  return el(
    "div",
    { class: "options" },
    el("div", { class: "chips wrap" }, FILTERS.slice(1).map((id) => el("button", { "aria-pressed": String(topics.includes(id)), onclick: () => setAlerts({ topics: flip(topics, id) }) }, CATEGORIES[id].name))),
    places.length > 0 && el("div", { class: "chips wrap" }, places.map((name) => el("button", { "aria-pressed": "true", "aria-label": `شيل ${name}`, onclick: () => setAlerts({ places: flip(places, name) }) }, `${name} ×`))),
    picker,
  );
}

function translationText() {
  if (!translation.on) return "العناوين هتظهر بلغتها الأصلية.";
  if (translation.state === "ready") return "شغالة على موبايلك من غير نت. الترجمة من Google Translate وممكن تغلط.";
  if (translation.state === "downloading") return "بننزّل ملف الترجمة...";
  if (translation.state === "failed") return "ملف الترجمة متحملش.";
  return "مستنية واي فاي عشان تنزّل ملف الترجمة، حوالي 30 ميجا مرة واحدة.";
}

function renderMore() {
  const root = $("#more");
  const top = root.scrollTop;
  const { alerts } = state;
  const parts = [
    el("h1", {}, "المزيد"),
    app?.enableAlerts && setting("إشعارات الأخبار المهمة", "خبر واحد في الساعة بالكتير، ومن غير إزعاج بالليل. بيستهلك حوالي 10 ميجا نت في اليوم.", alerts.on, () => (alerts.on ? setAlerts({ on: false }) : askForAlerts())),
    alerts.on && alertOptions(),
    state.alertsBlocked && el("p", { class: "note" }, "الإشعارات مقفولة من إعدادات الموبايل. ", el("button", { class: "link", onclick: () => app.openNotificationSettings() }, "افتح الإعدادات")),
    app?.startTranslator && setting("ترجمة الأخبار الإنجليزي", translationText(), translation.on, () => (setTranslation(!translation.on), render(), translate())),
    app?.startTranslator && translation.on && ["waiting", "failed"].includes(translation.state) && el("button", { class: "wide second", onclick: translateNow }, "نزّل ملف الترجمة دلوقتي"),
    setting("الوضع الليلي", "", isDark(), actions.theme),
    el("a", { class: "source", href: "#sources" }, el("div", {}, el("div", { class: "name" }, "الأخبار دي جاية منين؟"), el("div", { class: "meta" }, `${state.feeds.length - state.off.length} مصدر شغالين من ${state.feeds.length}`)), icon("next")),
    el(
      "section",
      { class: "legal" },
      el("h2", {}, "الخصوصية"),
      el("p", {}, "التطبيق مش بيطلب تسجيل، واختياراتك والأخبار المحفوظة على موبايلك بس، وبيتمسحوا مع التطبيق."),
      el("p", {}, "الموبايل بيتصل بمواقع الأخبار مباشرة، فكل موقع بيشوف عنوان الإنترنت بتاعك زي أي زيارة عادية."),
      el("p", {}, "الترجمة بتحصل على الموبايل والنصوص مش بتتبعت لحد، بس أداة الترجمة من جوجل بتبعتلها بيانات تشغيل زي نوع الموبايل وسرعة الأداء. المقال الكامل بيتفتح من موقعه الأصلي جوه التطبيق، وبيتترجم على الموبايل."),
      app?.versionName && el("p", {}, `النسخة ${app.versionName()}`),
    ),
  ];
  root.replaceChildren(...parts.filter(Boolean));
  root.scrollTop = top;
}

/* المصادر */
function health(feed) {
  if (state.off.includes(feed.id)) return "مقفول";
  const count = state.health[feed.id];
  if (count === undefined) return "لسه متحملش";
  if (count < 0) return "مردش آخر مرة";
  return count ? `${count} خبر آخر مرة` : "مفيش جديد آخر مرة";
}

function renderSources() {
  const top = $("#sources").scrollTop;
  $("#sources").replaceChildren(
    el("button", { class: "round", "aria-label": "رجوع", onclick: () => (history.length > 1 ? history.back() : location.replace("#more")) }, icon("back")),
    el("h1", {}, "الأخبار دي جاية منين؟"),
    el(
      "div",
      { class: "intro" },
      el("p", {}, `التطبيق بيقرا الأخبار من ${state.feeds.length} مصدر عن طريق RSS، ودي قايمة عناوين كل موقع بينشرها بنفسه. العنوان والملخص بتوع المصدر زي ما هما، وزرار "اقرا الخبر" بيفتح الموقع الأصلي.`),
      el("p", {}, "القسم ومكان الخبر على الكرة بيتحددوا لوحدهم من كلمات العنوان، فممكن يغلطوا أحياناً."),
      el("p", {}, "كل مصدر له سياسته وطريقته في عرض الخبر، فقارن بين أكتر من مصدر. وتقدر تقفل أي مصدر من هنا."),
    ),
    ...Object.entries(REGIONS).flatMap(([region, title]) => [
      el("h2", {}, title),
      ...state.feeds
        .filter((f) => f.region === region)
        .map((f) => {
          const on = !state.off.includes(f.id);
          return el(
            "div",
            { class: "source" },
            el(
              "div",
              {},
              el("div", { class: "name" }, f.name),
              el("div", { class: "meta" }, `${f.about}، ${f.lang === "ar" ? "بالعربي" : "بالإنجليزي"}، ${health(f)}`),
              el("a", { href: `https://${f.site}`, target: "_blank", rel: "noopener noreferrer", dir: "ltr" }, f.site),
            ),
            el("button", { class: "switch", role: "switch", "aria-checked": String(on), "aria-label": f.name, onclick: () => toggle(f.id, on) }),
          );
        }),
    ]),
  );
  $("#sources").scrollTop = top;
}

function toggle(id, on) {
  state.off = on ? [...state.off, id] : state.off.filter((x) => x !== id);
  store.set("off", state.off);
  renderSources();
  $(`#sources [aria-label="${state.feeds.find((f) => f.id === id).name}"]`)?.focus();
  if (!on) load();
}

/* التحديث: نسخة الرابط بس. لو مفيش نت أو الرابط وقع، التطبيق بيفتح عادي */
async function checkUpdate() {
  if (!app?.versionCode) return;
  try {
    const res = await fetch("api/update", { cache: "no-store" });
    if (!res.ok) return;
    const latest = await res.json();
    if (!(latest.code > app.versionCode())) return;
    $("#update-text").textContent = `لازم تنزّل النسخة ${latest.name} عشان تكمل. النسخة اللي عندك ${app.versionName()}.`;
    $("#update").hidden = false;
    $("#views").inert = $("#tabs").inert = true;
    $("#update-go").focus();
  } catch {
    /* هنجرب تاني المرة الجاية */
  }
}

/* التنقل */
function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("story=")) return { view: "story", url: decodeURIComponent(hash.slice(6)) };
  return { view: TABS[hash] || hash === "sources" ? hash : "globe" };
}

function render() {
  const { view, url } = route();
  document.body.dataset.view = view;
  $$(".view").forEach((v) => (v.hidden = v.id !== view));
  const tab = view === "sources" ? "more" : view;
  $$("#tabs button").forEach((b) => (b.dataset.view === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  if (view === "globe") renderGlobe();
  else if (view === "cards") renderCards();
  else if (view === "list") renderList();
  else if (view === "saved") renderSaved();
  else if (view === "more") renderMore();
  else if (view === "sources") renderSources();
  else renderStory(url);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

const systemDark = matchMedia("(prefers-color-scheme: dark)");
const actions = {
  refresh: load,
  listen,
  theme() {
    const theme = isDark() ? "light" : "dark";
    store.set("theme", theme);
    setTheme(theme);
    render();
  },
  search() {
    const form = $(".search");
    const open = route().view !== "list" || form.hidden;
    form.hidden = !open;
    if (!open) $("#q").value = state.query = "";
    if (route().view !== "list") location.replace("#list");
    renderList();
    if (open) setTimeout(() => $("#q").focus(), 60);
  },
};

setTheme(store.get("theme", systemDark.matches ? "dark" : "light"));
systemDark.addEventListener("change", (e) => {
  if (store.get("theme", null)) return;
  setTheme(e.matches ? "dark" : "light");
  render();
});
$$(".date").forEach((d) => (d.textContent = day.format(Date.now())));
$$("[data-act]").forEach((b) => {
  if (b.dataset.act === "listen" && !canSpeak) return b.remove();
  b.append(icon(b.dataset.act));
  b.addEventListener("click", actions[b.dataset.act]);
});
$("#tabs").append(
  ...Object.entries(TABS).map(([id, name]) => el("button", { "data-view": id, onclick: () => location.replace(`#${id}`) }, icon(id), el("span", {}, name))),
);
$(".search").addEventListener("submit", (e) => {
  e.preventDefault();
  $("#q").blur();
});
$("#q").addEventListener("input", (e) => {
  state.query = e.target.value;
  renderList();
});
$("#player").append(
  el("button", { class: "round", "data-play": "next", "aria-label": "الخبر اللي بعده", onclick: () => speak(speech.queue, speech.index + 1) }, icon("next")),
  el("button", { class: "round", "aria-label": "وقّف القراءة", onclick: () => ((speech.error = ""), stopSpeaking()) }, icon("stop")),
);
$("#globe .invite").append(
  el("p", {}, "تحب يوصلك إشعار بالأخبار المهمة؟"),
  el("button", { onclick: askForAlerts }, "فعّل"),
  el("button", { onclick: () => (store.set("invited", true), render()) }, "لأ"),
);
on("translation", () => {
  if (route().view === "more" || route().view === "story") render();
  translate();
});
addEventListener("hashchange", render);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  checkUpdate();
  if (Date.now() - state.at > 10 * 60e3) load();
});
$("#update-go").addEventListener("click", () => app.downloadUpdate());
checkUpdate();

state.feeds = await (await fetch("feeds.json")).json();
if (state.alerts.on) app?.scheduleAlerts?.(true);
startTranslation();
load();
