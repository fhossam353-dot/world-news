import { CATEGORIES, parseFeed, merge, select, decodeBytes } from "./news.js";
import { Globe } from "./globe.js";
import { SCENES } from "./scenes.js";
import { PLACES } from "./places.js";
import { store } from "./store.js";
import { related } from "./similar.js";
import { DEFAULTS, BRIEF, pickBrief, dayKey, isWanted, mainNews } from "./alerts.js";
import { keepStories, timeline } from "./archive.js";
import { keepWar } from "./heat.js";
import { topicTest, collect } from "./topics.js";
import { loadRates } from "./rates.js";
import { widgetData } from "./widget.js";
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
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  expand: "M4 10V4h6M20 14v6h-6M4 4l6 6M20 20l-6-6",
  shrink: "M10 4v6H4M14 20v-6h6M10 10L4 4M14 14l6 6",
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
const REGIONS = { us: "أخبار أمريكية", egypt: "أخبار مصرية", world: "أخبار عربية وعالمية", sport: "رياضة" };
const SIZES = [["عادي", 1], ["كبير", 1.15], ["أكبر", 1.3]];
const PAGES = "https://github.com/fhossam353-dot/world-news/blob/main/";
const CONTACT_PAGE = `${PAGES}CONTACT.md`;
const PRIVACY_PAGE = `${PAGES}PRIVACY.md`;
const EMAIL = "hf698859@gmail.com";
const DOWNLOAD = "https://github.com/fhossam353-dot/world-news/releases/latest/download/world-news.apk";
const SECTIONS = ["war", "economy", "sport", "egypt", "arab", "europe", "us", "world"];
const FAMOUS = ["السعودية", "الإمارات", "غزة", "السودان", "ليبيا", "سوريا", "تركيا", "روسيا", "أوكرانيا", "إيران"];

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
  land: null, // الدولة اللي المستخدم داس عليها على الخريطة
  card: null,
  loading: false,
  failed: false,
  open: null,
  original: false,
  saved: store.get("saved", []),
  alerts: { ...DEFAULTS, ...store.get("alerts", {}) },
  alertsBlocked: false,
  asking: "alerts",
  brief: { ...BRIEF, ...store.get("brief", {}) },
  topics: store.get("topics", []),
  topicNews: store.get("topicNews", {}),
  rates: [],
  warNews: store.get("warNews", []),
  welcomed: store.get("welcomed", false),
  saver: store.get("saver", false),
  reporting: false,
  size: store.get("size", 1),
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
const countryOf = new Map(PLACES.map(([name, , , country]) => [name, country]));
let archived;
const archive = () => (archived ??= store.get("archive", []));
const findStory = (url) =>
  [state.items, state.saved, Object.values(state.topicNews), state.warNews, store.get("alertLog", {}).stories ?? [], store.get("briefToday", {}).items ?? [], store.get("news", {}).items ?? [], archive()]
    .flat(2)
    .find((n) => n.url === url) ?? (state.open?.url === url ? state.open : null);
const active = (items) => items.filter((n) => !state.off.includes(n.source));
// أول خبر ظاهر بيبقى عربي لو فيه واحد من أحدث الأخبار، والرياضة مبتتصدرش غير في قسمها
const headline = (items) => {
  const top = items.slice(0, 25).filter(arabicTitle);
  return top.find((n) => n.cat !== "sport") ?? top[0] ?? items[0];
};
const hasChoices = () => state.alerts.topics.length + state.alerts.places.length + state.topics.length > 0;
const filters = () => [...(hasChoices() ? ["mine"] : []), "all", ...SECTIONS];

function mine() {
  const follows = state.topics.map(topicTest).map((test) => (n) => test(n, arabicText(n)));
  return active(state.items).filter((n) => isWanted(n, state.alerts, follows));
}

function visible(query = "") {
  if (state.cat === "mine" && !query) return mine();
  const all = active(state.items);
  const found = select(all, state.cat, query);
  if (!query) return found;
  const translated = select(all.filter(isTranslated).map((n) => ({ ...n, title: titleOf(n), summary: summaryOf(n), url: n.url })), state.cat, query);
  const urls = new Set([...found, ...translated].map((n) => n.url));
  return all.filter((n) => urls.has(n.url));
}

/* التحميل */
const onMobileData = () => app?.isMetered?.() ?? (navigator.connection?.type === "cellular" || navigator.connection?.saveData === true);
const saving = () => state.saver && onMobileData();
const feedsNow = () => state.feeds.filter((f) => !state.off.includes(f.id) && (f.alerts || !saving()));

async function load() {
  if (state.loading) return;
  state.loading = true;
  document.body.classList.add("busy");
  render();
  const fresh = [];
  const feeds = feedsNow();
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
    // المصدر اللي وقع أو اتأجل المرة دي بنسيب أخباره القديمة
    const missed = (id) => state.health[id] === -1 || !feeds.some((f) => f.id === id);
    const kept = state.items.filter((n) => missed(n.source) && !state.off.includes(n.source) && Date.now() - n.date < 2 * 864e5);
    state.items = merge([...fresh, kept]);
    state.at = Date.now();
    store.set("news", { at: state.at, items: state.items.slice(0, 300) });
  }
  store.set("health", state.health);
  state.loading = false;
  document.body.classList.remove("busy");
  console.info(`news: ${state.items.length} items, ${feeds.filter((f) => state.health[f.id] > 0).length}/${feeds.length} sources`);
  if (items.length) {
    followTopics();
    state.warNews = keepWar(active(state.items), state.warNews);
    store.set("warNews", state.warNews);
    archived = keepStories(active(state.items), archive(), arabicTitle);
    store.set("archive", archived);
    const main = mainNews(active(state.items), state.alerts);
    app?.setWidget?.(JSON.stringify(widgetData([headline(main), ...main.filter(arabicTitle)].filter((n, i, all) => n && all.indexOf(n) === i), titleOf, CATEGORIES)));
  }
  render();
  translate();
}

const translate = () => translateAll(active(state.items).slice(0, 200), [...state.items, ...state.saved], refresh);

// بيحدث الشاشة من غير ما يقطع على المستخدم وهو بيقرا
function refresh() {
  if (!document.hidden) render();
}

function statusText(count) {
  if (state.loading && !state.items.length) return `بنجيب الأخبار من ${feedsNow().length} مصدر...`;
  if (state.failed && state.items.length) return `مفيش اتصال. دي آخر أخبار محفوظة، الساعة ${when(state.at)}.`;
  if (state.failed) return "معرفناش نجيب الأخبار. اتأكد من النت ودوس تحديث.";
  if (!count && state.cat === "mine") return "مفيش أخبار من اختياراتك دلوقتي. زود اختيارات من المزيد، أو بص على قسم الكل.";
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
    ...filters().map((id) =>
      el(
        "button",
        {
          "aria-pressed": String(state.cat === id),
          style: colored && state.cat === id ? `background:${toneOf(id)};color:#fff` : undefined,
          onclick: () => {
            state.cat = id;
            state.picked = state.card = state.land = null;
            render();
          },
        },
        CATEGORIES[id].name,
      ),
    ),
  );
}

/* الكرة الأرضية */
const globe = new Globe($("#globe canvas"), {
  onPick(name) {
    const story = onGlobe().find((n) => n.place?.name === name);
    if (!story) return;
    state.picked = story.url;
    if (state.land && !isHere(story)) state.land = null;
    renderGlobe();
    $("#globe .picked")?.scrollIntoView({ block: "nearest" });
  },
  // دوسة على الدولة بتجيب أخبارها، ودوسة على البحر بترجع كل الأخبار
  onCountry(country) {
    const land = country?.code && country.name ? country : null;
    if (!land && !state.land) return;
    state.land = land;
    state.picked = null;
    renderGlobe();
    $("#globe .rows").scrollTop = 0;
    if (land) globe.visit(land);
  },
});
const isHere = (n) => countryOf.get(n.place?.name) === state.land?.code;
globe.onZoom = (zoom, max) => {
  $("#globe").classList.toggle("near", zoom > 1.1);
  $("#globe [data-zoom=in]").disabled = zoom >= max;
  $("#globe [data-zoom=out]").disabled = zoom <= 1;
};

// خريطة الحروب بتجمع آخر 7 أيام، وباقي الأقسام أخبارها الحالية
const onGlobe = () => (state.cat === "war" ? merge([visible(), state.warNews.filter((n) => !state.off.includes(n.source))]) : visible());

function hotPlaces(spots) {
  const box = $("#globe .heat");
  box.hidden = state.cat !== "war" || !spots.length;
  if (box.hidden) return;
  const top = [...spots].sort((a, b) => b.count - a.count).slice(0, 8);
  box.replaceChildren(
    el("p", { class: "meta" }, "الأماكن الأكتر ذكراً في أخبار الحروب، آخر 7 أيام"),
    el(
      "ol",
      {},
      top.map((s) => el("li", {}, el("button", { "aria-pressed": String(s.name === globe.selected), onclick: () => globe.onPick(s.name) }, s.name, el("b", {}, String(s.count))))),
    ),
  );
}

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

function renderLand(count) {
  const box = $("#globe .here");
  box.hidden = !state.land;
  if (box.hidden) return;
  box.replaceChildren(
    el("h2", {}, `أخبار ${state.land.name}`, count > 0 && el("b", {}, String(count))),
    el("button", { onclick: () => globe.onCountry(null) }, "كل العالم"),
  );
}

function renderGlobe() {
  const everywhere = onGlobe();
  const all = state.land ? everywhere.filter(isHere) : everywhere;
  renderLand(all.length);
  const lead = headline(all.filter((n) => n.place)) ?? all[0];
  const picked = all.find((n) => n.url === state.picked) ?? lead;
  const items = [...new Set([lead, ...all.slice(0, 80), picked])].filter(Boolean);
  chips($("#globe .chips"));
  $("#globe .status").textContent = state.land && !items.length && !state.loading ? "مفيش أخبار عنها دلوقتي في القسم ده. جرّب قسم الكل، أو دوس على دولة تانية." : statusText(items.length);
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
  const spots = spotsOf(everywhere).map((s) => (state.cat === "war" ? { ...s, heat: true } : s));
  const drawn = JSON.stringify(spots);
  if (drawn !== globe.drawn) globe.setSpots(spots);
  globe.drawn = drawn;
  globe.land = state.land?.code ?? countryOf.get(picked?.place?.name) ?? null;
  if (globe.selected !== (picked?.place?.name ?? null)) globe.focus(picked?.place?.name ?? null);
  else globe.draw();
  hotPlaces(spots);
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
  const scene = SCENES[n?.cat ?? state.cat] ?? SCENES.world;
  document.body.style.setProperty("--ground", scene.ground);
  root.style.background = scene.ground;
  const art = el("div", { class: scene.top === "#ffffff" ? "art shade" : "art", style: `color:${scene.top}` });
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
  renderRates();
  $("#list h2").textContent = state.query ? "نتايج البحث" : heading;
  const query = state.query.trim();
  $("#list .follow").replaceChildren(...(query.length > 1 ? [el("button", { class: "wide second", onclick: () => (state.topics.includes(query) ? (location.hash = `topic=${encodeURIComponent(query)}`) : follow(query)) }, state.topics.includes(query) ? `افتح موضوع «${query}»` : `تابع موضوع «${query}»`)] : []));
  $("#list .status").textContent = statusText(items.length);
  $("#list .rows").replaceChildren(...items.filter((n) => n !== lead).slice(0, 100).map(row));
}

/* الأسعار: في قسم الاقتصاد بس */
const money = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("ar-EG-u-nu-latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let askedRates = 0;

function renderRates() {
  const box = $("#list .rates");
  const wanted = state.cat === "economy" && !state.query;
  box.hidden = !wanted || !state.rates.length;
  if (wanted && Date.now() - askedRates > 5 * 6e4) {
    askedRates = Date.now();
    loadRates().then((rates) => {
      state.rates = rates;
      if (route().view === "list") renderRates();
    });
  }
  if (box.hidden) return;
  const source = (name, url) => el("a", { href: url, target: "_blank", rel: "noopener noreferrer", dir: "ltr" }, name);
  box.replaceChildren(
    el("div", { class: "strip" }, state.rates.map(([name, value, unit]) => el("div", {}, el("span", {}, name), el("b", {}, value < 1000 ? cents.format(value) : money.format(value)), el("small", {}, unit)))),
    el("p", { class: "note" }, "سعر عالمي تقريبي محسوب بالجنيه، وسعر الصاغة والبنوك بيختلف. المصدر: ", source("Rates By Exchange Rate API", "https://www.exchangerate-api.com"), "، ", source("xaus.com", "https://xaus.com"), "."),
  );
}

/* صفحة الخبر */
function renderStory(url) {
  const n = findStory(url);
  if (!n) return location.replace("#list");
  const reopened = state.open?.url === url;
  if (!reopened) state.original = state.reporting = false;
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
      ? el("button", { class: kind, onclick: () => app.openArticle(n.url, english, arabic, Math.round(state.size * 100)) }, label)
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
      tale(n),
      also.length > 0 &&
        el(
          "section",
          {},
          el("h2", {}, "أخبار تانية في نفس القسم"),
          also.map((x) => el("a", { class: "also", href: storyLink(x) }, el("time", { class: "meta" }, when(x.date)), el("span", { class: "title", dir: "auto" }, titleOf(x)))),
        ),
      report(n),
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

/* قصة الخبر يوم بيوم، من الأخبار اللي التطبيق شافها قبل كده */
function tale(n) {
  const days = timeline(n, archive().filter((x) => !state.off.includes(x.source)), arabicTitle);
  if (!days.length) return null;
  return el(
    "section",
    { class: "tale" },
    el("h2", {}, "القصة من أولها"),
    el(
      "ol",
      {},
      days.map(({ day: date, stories }) =>
        el(
          "li",
          {},
          el("time", {}, dayName(date)),
          stories.map((x) =>
            x.url === n.url
              ? el("p", { class: "title now", dir: "auto" }, el("b", {}, "الخبر ده: "), titleOf(x))
              : el("a", { href: storyLink(x) }, el("span", { class: "title", dir: "auto" }, titleOf(x)), el("span", { class: "meta" }, x.sourceName)),
          ),
        ),
      ),
    ),
    el("p", { class: "note" }, "الأخبار دي متجمعة أوتوماتيك من الكلام المشترك في العناوين، فممكن يدخل فيها خبر ملوش علاقة."),
  );
}

function dayName(date) {
  const days = Math.round((dayStart(Date.now()) - date) / 864e5);
  return days < 1 ? "النهارده" : days === 1 ? "امبارح" : day.format(date);
}

/* بلّغ عن غلطة: بيفتح الإيميل والكلام مكتوب جاهز */
const MISTAKES = ["المكان على الخريطة غلط", "القسم غلط", "الترجمة غلط", "الرابط مش بيفتح", "حاجة تانية"];

function report(n) {
  const mail = (mistake) => {
    const lines = [
      "لو عاوز تضيف حاجة اكتبها هنا:", "", "", "—", `الغلطة: ${mistake}`, `الخبر: ${n.title}`, isTranslated(n) && `الترجمة: ${titleOf(n)}`, `المصدر: ${n.sourceName}`,
      `المكان عندنا: ${n.place?.name ?? "مش محدد"}`, `القسم عندنا: ${CATEGORIES[n.cat].name}`, `الرابط: ${n.url}`, app?.versionName && `النسخة: ${app.versionName()}`,
    ].filter((line) => typeof line === "string");
    return `mailto:${EMAIL}?subject=${encodeURIComponent(`غلطة في خبر: ${mistake}`)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
  };
  return el(
    "section",
    { class: "report" },
    el("button", { class: "link", "aria-expanded": String(state.reporting), onclick: () => ((state.reporting = !state.reporting), render()) }, "في غلطة في الخبر ده؟ بلّغنا"),
    state.reporting && el("p", { class: "meta" }, "اختار الغلطة، والإيميل هيتفتح مكتوب جاهز، دوس إرسال بس."),
    state.reporting && el("div", { class: "chips wrap" }, MISTAKES.map((mistake) => el("a", { href: mail(mistake) }, mistake))),
  );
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

async function shareApp() {
  const link = app?.appLink?.() || DOWNLOAD;
  const text = "تطبيق أخبار العالم: أخبار الدنيا كلها على خريطة واحدة، وبالعربي";
  if (app) return app.share(text, link);
  try {
    if (navigator.share) await navigator.share({ title: text, url: link });
    else await navigator.clipboard.writeText(link);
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

/* المواضيع والمحفوظ */
const arabicText = (n) => (isTranslated(n) ? `${titleOf(n)} ${summaryOf(n)}` : "");

function followTopics() {
  state.topicNews = collect(state.topics, active(state.items), state.topicNews, arabicText);
  store.set("topicNews", state.topicNews);
}

function follow(topic) {
  topic = topic.trim().slice(0, 40);
  if (!topic || !/[\p{L}\p{N}]/u.test(topic)) return;
  if (!state.topics.includes(topic)) state.topics = [topic, ...state.topics].slice(0, 15);
  store.set("topics", state.topics);
  followTopics();
  location.hash = `topic=${encodeURIComponent(topic)}`;
}

function unfollow(topic) {
  state.topics = state.topics.filter((t) => t !== topic);
  store.set("topics", state.topics);
  followTopics();
  leave("#saved");
}

const leave = (home) => (history.length > 1 ? history.back() : location.replace(home));
const backButton = (home) => el("button", { class: "round", "aria-label": "رجوع", onclick: () => leave(home) }, icon("back"));

function renderSaved() {
  const root = $("#saved");
  const top = root.scrollTop;
  const typed = $("#topic")?.value ?? "";
  const form = el(
    "form",
    { class: "add" },
    el("input", { id: "topic", placeholder: "اكتب موضوع: السودان، الدهب...", "aria-label": "موضوع جديد", autocomplete: "off", maxlength: "40" }),
    el("button", { class: "wide" }, "تابع"),
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const topic = $("#topic").value;
    $("#topic").value = "";
    follow(topic);
  });
  root.replaceChildren(
    el("h1", {}, "المحفوظ"),
    el("h2", {}, "مواضيع بتابعها"),
    form,
    state.topics.length
      ? el(
          "div",
          {},
          state.topics.map((topic) => {
            const news = state.topicNews[topic] ?? [];
            return el("a", { class: "source", href: `#topic=${encodeURIComponent(topic)}` }, el("div", {}, el("div", { class: "name" }, topic), el("div", { class: "meta" }, news.length ? `${news.length} خبر، آخرهم ${when(news[0].date)}` : "مفيش أخبار لسه")), icon("next"));
          }),
        )
      : el("p", { class: "status" }, "تابع موضوع وهتلاقي كل أخباره هنا مترتبة بالوقت."),
    el("h2", {}, "أخبار محفوظة"),
    state.saved.length
      ? el("div", { class: "rows" }, state.saved.map(row))
      : el("p", { class: "status" }, "افتح أي خبر ودوس علامة الحفظ فوق، وهتلاقيه هنا حتى من غير نت."),
  );
  $("#topic").value = typed;
  root.scrollTop = top;
}

function renderTopic(topic) {
  const news = state.topicNews[topic] ?? active(state.items).filter((n) => topicTest(topic)(n, arabicText(n)));
  const followed = state.topics.includes(topic);
  $("#topicpage").replaceChildren(
    backButton("#saved"),
    el("h1", {}, topic),
    el("p", { class: "status" }, news.length ? `${news.length} خبر من آخر 30 يوم، الأحدث الأول.` : "مفيش أخبار عن الموضوع ده لسه. هتظهر هنا أول ما تنزل."),
    el("button", { class: "wide second", onclick: () => (followed ? unfollow(topic) : follow(topic)) }, followed ? "بطّل متابعة" : "تابع الموضوع"),
    el("div", { class: "rows" }, news.map(row)),
  );
}

/* موجز الصبح */
function briefStories() {
  const sent = store.get("briefToday", {});
  return sent.day === dayKey(Date.now()) ? sent.items : pickBrief(mainNews(active(state.items), state.alerts).filter(arabicTitle), arabicTitle);
}

const ORDER = ["الخبر الأول", "الخبر التاني", "الخبر التالت", "الخبر الرابع", "الخبر الخامس"];
const speakBrief = (stories) => speak(stories.map((n, i) => ({ title: titleOf(n), text: `${ORDER[i]}، من ${n.sourceName}. ${titleOf(n)}. ${summaryOf(n)}` })));

function renderBrief(listenNow) {
  const stories = briefStories();
  $("#brief").replaceChildren(
    backButton("#more"),
    el("h1", {}, "موجز النهارده"),
    el("p", { class: "status" }, stories.length ? `أهم ${stories.length} أخبار، ${day.format(Date.now())}. الأهم هو اللي نشره مصادر أكتر.` : statusText(0) || "لسه مفيش أخبار كفاية للموجز."),
    ...(canSpeak && stories.length ? [el("button", { class: "wide", onclick: () => speakBrief(stories) }, "اسمع الموجز")] : []),
    el("div", { class: "rows" }, stories.map(row)),
  );
  if (!listenNow) return;
  location.replace("#brief");
  if (canSpeak && stories.length) speakBrief(stories);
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
const schedule = () => app?.scheduleAlerts?.(state.alerts.on || state.brief.on);

function setAlerts(change) {
  Object.assign(state.alerts, change);
  store.set("alerts", state.alerts);
  schedule();
  render();
}

function setBrief(change) {
  Object.assign(state.brief, change);
  store.set("brief", state.brief);
  schedule();
  render();
}

function askFor(what) {
  state.asking = what;
  state.alertsBlocked = false;
  app.enableAlerts();
}
on("alerts", (allowed) => {
  state.alertsBlocked = !allowed;
  (state.asking === "brief" ? setBrief : setAlerts)({ on: allowed });
});

function setSize(size) {
  state.size = size;
  store.set("size", size);
  document.documentElement.style.setProperty("--t", size);
  render();
}

function briefHour() {
  const pick = el("select", { "aria-label": "ساعة الموجز" }, [5, 6, 7, 8, 9, 10, 11, 12].map((h) => el("option", { value: h, selected: h === state.brief.hour }, h === 12 ? "الساعة 12 الضهر" : `الساعة ${h} الصبح`)));
  pick.addEventListener("change", () => setBrief({ hour: Number(pick.value) }));
  return el("div", { class: "options" }, pick);
}

const setting = (title, text, on, onclick) =>
  el(
    "div",
    { class: "source" },
    el("div", {}, el("div", { class: "name" }, title), text && el("div", { class: "meta" }, text)),
    el("button", { class: "switch", role: "switch", "aria-checked": String(on), "aria-label": title, onclick }),
  );

/* الترحيب واختيارات المستخدم: نفسها بتعمل قسم "ليك" وبتحدد الإشعارات */
const hello = new Globe($("#welcome canvas"));

function choices() {
  const { topics, places } = state.alerts;
  const flip = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const flipPlace = (name) => {
    setAlerts({ places: flip(places, name) });
    hello.focus(state.alerts.places.includes(name) ? name : null);
  };
  const picker = el(
    "select",
    { "aria-label": "ضيف بلد" },
    el("option", { value: "" }, "بلد أو مدينة تانية..."),
    PLACES.map(([name]) => name).filter((name) => !places.includes(name)).sort((a, b) => a.localeCompare(b, "ar")).map((name) => el("option", { value: name }, name)),
  );
  picker.addEventListener("change", () => picker.value && flipPlace(picker.value));
  const chip = (name, on, onclick) => el("button", { "aria-pressed": String(on), onclick }, name);
  return [
    el("h2", {}, "إيه اللي يهمك؟"),
    el("div", { class: "chips wrap" }, SECTIONS.map((id) => chip(CATEGORIES[id].name, topics.includes(id), () => setAlerts({ topics: flip(topics, id) })))),
    el("h2", {}, "بلاد عاوز تتابعها"),
    el("div", { class: "chips wrap" }, [...new Set([...FAMOUS, ...places])].map((name) => chip(name, places.includes(name), () => flipPlace(name)))),
    picker,
  ];
}

function renderWelcome() {
  const root = $("#welcome");
  const top = root.scrollTop;
  const { alerts, brief, welcomed } = state;
  $("#welcome .choices").replaceChildren(
    el("h1", {}, welcomed ? "اختياراتك" : "أهلاً بيك في أخبار العالم"),
    el("p", { class: "status" }, "اختار اللي يهمك، وهتلاقي أخباره في قسم \"ليك\". وتقدر تغيّره في أي وقت من المزيد."),
    ...choices(),
    ...(app?.enableAlerts && !welcomed
      ? [
          el("h2", {}, "عاوزنا نبعتلك؟"),
          setting("الأخبار المهمة من اختياراتك", "خبر واحد في الساعة بالكتير، ومن غير إزعاج بالليل.", alerts.on, () => (alerts.on ? setAlerts({ on: false }) : askFor("alerts"))),
          setting("موجز الصبح", "إشعار واحد كل يوم بأهم 5 أخبار.", brief.on, () => (brief.on ? setBrief({ on: false }) : askFor("brief"))),
        ]
      : []),
    el("button", { class: "wide start", onclick: start }, welcomed ? "تمام" : "ابدأ"),
  );
  hello.setSpots(PLACES.filter(([name]) => alerts.places.includes(name)).map(([name, lon, lat]) => ({ name, lon, lat, cat: "mine", count: 1 })));
  root.scrollTop = top;
}

function start() {
  const first = !state.welcomed;
  state.welcomed = true;
  store.set("welcomed", true);
  state.cat = hasChoices() ? "mine" : "all";
  chipScroll = 0;
  state.picked = state.card = null;
  location.replace("#globe");
  if (first) render();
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
    el("a", { class: "source", href: "#welcome" }, el("div", {}, el("div", { class: "name" }, "اختياراتك"), el("div", { class: "meta" }, join(...alerts.topics.map((id) => CATEGORIES[id].name), ...alerts.places) || "لسه مخترتش حاجة")), icon("next")),
    app?.enableAlerts && setting("إشعارات الأخبار المهمة", "من اختياراتك، خبر واحد في الساعة بالكتير، ومن غير إزعاج بالليل. بيستهلك حوالي 10 ميجا نت في اليوم.", alerts.on, () => (alerts.on ? setAlerts({ on: false }) : askFor("alerts"))),
    state.alertsBlocked && el("p", { class: "note" }, "الإشعارات مقفولة من إعدادات الموبايل. ", el("button", { class: "link", onclick: () => app.openNotificationSettings() }, "افتح الإعدادات")),
    app?.enableAlerts && setting("موجز الصبح", "إشعار واحد كل يوم بأهم 5 أخبار، وبيوصل خلال نص ساعة تقريباً من المعاد.", state.brief.on, () => (state.brief.on ? setBrief({ on: false }) : askFor("brief"))),
    state.brief.on && app?.enableAlerts && briefHour(),
    el("a", { class: "source", href: "#brief" }, el("div", {}, el("div", { class: "name" }, "موجز النهارده"), el("div", { class: "meta" }, "أهم 5 أخبار دلوقتي، تقراهم أو تسمعهم")), icon("next")),
    app?.canPinWidget?.() && el("button", { class: "source", onclick: () => app.pinWidget() }, el("div", {}, el("div", { class: "name" }, "ويدجت الأخبار"), el("div", { class: "meta" }, "ضيف آخر الأخبار على شاشة الموبايل الرئيسية")), icon("next")),
    el("div", { class: "source stack" }, el("div", { class: "name" }, "حجم الخط"), el("div", { class: "chips sizes" }, SIZES.map(([name, size]) => el("button", { "aria-pressed": String(state.size === size), onclick: () => setSize(size) }, name)))),
    app?.startTranslator && setting("ترجمة الأخبار الإنجليزي", translationText(), translation.on, () => (setTranslation(!translation.on), render(), translate())),
    app?.startTranslator && translation.on && ["waiting", "failed"].includes(translation.state) && el("button", { class: "wide second", onclick: translateNow }, "نزّل ملف الترجمة دلوقتي"),
    setting("توفير النت", `على باقة الموبايل بيجيب من ${state.feeds.filter((f) => f.alerts).length} مصدر أساسي بس، والإشعارات بتتفحص كل ساعتين. على الواي فاي كل حاجة بترجع كاملة.`, state.saver, () => ((state.saver = !state.saver), store.set("saver", state.saver), render(), state.saver || load())),
    setting("الوضع الليلي", "", isDark(), actions.theme),
    el("a", { class: "source", href: "#sources" }, el("div", {}, el("div", { class: "name" }, "الأخبار دي جاية منين؟"), el("div", { class: "meta" }, `${state.feeds.length - state.off.length} مصدر شغالين من ${state.feeds.length}`)), icon("next")),
    el("button", { class: "source", onclick: shareApp }, el("div", {}, el("div", { class: "name" }, "شارك التطبيق"), el("div", { class: "meta" }, "ابعت رابط التحميل لصحابك على واتساب أو أي تطبيق")), icon("share")),
    el(
      "section",
      { class: "legal" },
      el("h2", {}, "الخصوصية"),
      el("p", {}, "التطبيق مش بيطلب تسجيل، واختياراتك والأخبار المحفوظة على موبايلك بس، وبيتمسحوا مع التطبيق."),
      el("p", {}, "الموبايل بيتصل بمواقع الأخبار مباشرة، فكل موقع بيشوف عنوان الإنترنت بتاعك زي أي زيارة عادية."),
      el("p", {}, "الترجمة بتحصل على الموبايل والنصوص مش بتتبعت لحد، بس أداة الترجمة من جوجل بتبعتلها بيانات تشغيل زي نوع الموبايل وسرعة الأداء ورقم تثبيت عشوائي. المقال الكامل بيتفتح من موقعه الأصلي جوه التطبيق، وبيتترجم على الموبايل."),
      el("p", {}, "أسعار الدولار والدهب بتيجي من exchangerate-api.com وxaus.com لما تفتح قسم الاقتصاد."),
      el("p", {}, "لما تبلّغ عن غلطة، الإيميل بيتبعت من عندك إنت وبعد ما تشوفه، والتطبيق مش بيبعت حاجة لوحده."),
    ),
    el(
      "section",
      { class: "legal" },
      el("h2", {}, "الخريطة"),
      el("p", {}, "صورة الأرض من ناسا (NASA Blue Marble)، والحدود والأسماء من Natural Earth. الحدود مرسومة حسب وجهة النظر المصرية، والخط المتقطع معناه حدود مختلف عليها أو مش نهائية."),
    ),
    el(
      "section",
      { class: "legal" },
      el("h2", {}, "تواصل معانا"),
      el("p", {}, "لو عندك مشكلة أو اقتراح، أو صاحب موقع وعاوز تشيل مصدرك، ابعتلنا:"),
      el("p", {}, el("a", { class: "link", href: `mailto:${EMAIL}`, dir: "ltr" }, EMAIL)),
      el("p", {}, el("a", { class: "link", href: CONTACT_PAGE, target: "_blank", rel: "noopener noreferrer" }, "صفحة التواصل"), " و", el("a", { class: "link", href: PRIVACY_PAGE, target: "_blank", rel: "noopener noreferrer" }, "سياسة الخصوصية")),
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
  if (!state.welcomed || hash === "welcome") return { view: "welcome" };
  if (hash.startsWith("topic=")) return { view: "topicpage", topic: decodeURIComponent(hash.slice(6)) };
  if (hash === "brief" || hash === "brief=listen") return { view: "brief", listenNow: hash !== "brief" };
  return { view: TABS[hash] || hash === "sources" ? hash : "globe" };
}

function render() {
  const { view, url, topic, listenNow } = route();
  document.body.dataset.view = view;
  $("#tabs").hidden = !state.welcomed;
  $$(".view").forEach((v) => (v.hidden = v.id !== view));
  const tab = { sources: "more", brief: "more", welcome: "more", topicpage: "saved" }[view] ?? view;
  $$("#tabs button").forEach((b) => (b.dataset.view === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  if (view === "globe") renderGlobe();
  else if (view === "cards") renderCards();
  else if (view === "list") renderList();
  else if (view === "saved") renderSaved();
  else if (view === "more") renderMore();
  else if (view === "topicpage") renderTopic(topic);
  else if (view === "welcome") renderWelcome();
  else if (view === "brief") renderBrief(listenNow);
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
    if (open) state.cat = "all";
    if (!open) $("#q").value = state.query = "";
    if (route().view !== "list") location.replace("#list");
    renderList();
    if (open) setTimeout(() => $("#q").focus(), 60);
  },
};

document.documentElement.style.setProperty("--t", state.size);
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
const zoomButton = (id, name, label, onclick) => el("button", { class: "round", "data-zoom": id, "aria-label": label, onclick }, icon(name));
$("#globe .zoom").append(
  zoomButton("full", "expand", "كبّر الخريطة", (e) => {
    const full = $("#globe").classList.toggle("full");
    e.currentTarget.replaceChildren(icon(full ? "shrink" : "expand"));
    e.currentTarget.setAttribute("aria-label", full ? "صغّر الخريطة" : "كبّر الخريطة");
    requestAnimationFrame(() => globe.focus(globe.selected));
  }),
  zoomButton("in", "plus", "قرّب", () => globe.zoomBy(1.7)),
  zoomButton("out", "minus", "بعّد", () => globe.zoomBy(1 / 1.7)),
);
globe.setZoom(1);
on("translation", () => {
  if (route().view === "more" || route().view === "story") render();
  translate();
});
addEventListener("hashchange", render);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  checkUpdate();
  if (Date.now() - state.at > (saving() ? 30 : 10) * 60e3) load();
});
$("#update-go").addEventListener("click", () => app.downloadUpdate());
checkUpdate();

if (state.welcomed && hasChoices()) state.cat = "mine";

state.feeds = await (await fetch("feeds.json")).json();
schedule();
startTranslation();
load();
