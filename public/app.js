import { CATEGORIES, parseFeed, merge, select, decodeBytes, norm } from "./news.js";
import { Globe } from "./globe.js";
import { loadMap } from "./map.js";
import { PLACES } from "./places.js";
import { store } from "./store.js";
import { relatedIn } from "./similar.js";
import { DEFAULTS, BRIEF, pickBrief, dayKey, isWanted, mainNews } from "./alerts.js";
import { keepStories, timeline } from "./archive.js";
import { keepWar } from "./heat.js";
import { topicTest, collect } from "./topics.js";
import { loadRates } from "./rates.js";
import { widgetData } from "./widget.js";
import { shareCard } from "./sharecard.js";
import { $, $$, el, icon, openSheet, closeSheet } from "./dom.js";
import { day, when, ago, dayName, stories, readingTime, money } from "./time.js";
import { breathe, whenIdle } from "./pace.js";
import { listenTo, voiceSheet, voiceText, speedText } from "./voice.js";
import { articleOf, retryArticle, renderText, forgetText, spokenText, markSpoken, applyReading, readingSheet, readingZoom } from "./reading.js";
import {
  app, on, translation, startTranslation, setTranslation, translateAll, translateFirst, arabicTitle, titleOf, summaryOf, isTranslated,
  canSpeak, speech, speak, stopSpeaking, fetchFeed,
} from "./native.js";

const TABS = { news: "الأخبار", map: "الخريطة", brief: "الموجز", more: "المزيد" };
const PAGES = ["news", "map", "more", "saved", "sources", "search"];
const OLD_NAMES = { globe: "map", cards: "news", list: "news" };
const REGIONS = { us: "أخبار أمريكية", egypt: "أخبار مصرية", world: "أخبار عربية وعالمية", sport: "رياضة" };
const SIZES = [["عادي", 1], ["كبير", 1.15], ["أكبر", 1.3]];
const DOCS = "https://github.com/fhossam353-dot/world-news/blob/main/";
const CONTACT_PAGE = `${DOCS}CONTACT.md`;
const PRIVACY_PAGE = `${DOCS}PRIVACY.md`;
const EMAIL = "hf698859@gmail.com";
const DOWNLOAD = "https://github.com/fhossam353-dot/world-news/releases/latest/download/world-news.apk";
const SECTIONS = ["war", "economy", "sport", "egypt", "arab", "europe", "us", "world"];
const FAMOUS = ["السعودية", "الإمارات", "غزة", "السودان", "ليبيا", "سوريا", "تركيا", "روسيا", "أوكرانيا", "إيران"];

const last = store.get("news", { at: 0, items: [] });
const state = {
  feeds: [],
  items: last.items,
  at: last.at,
  health: store.get("health", {}),
  off: store.get("off", []),
  cat: "all",
  query: "",
  lead: null, // الخبر اللي باين فوق في الأخبار
  land: null, // الدولة اللي المستخدم اختارها على الخريطة
  spot: null, // أو النقطة: مدينة أو مكان
  slide: 0, // الخبر اللي باين في الموجز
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

const join = (...parts) => parts.filter(Boolean).join("، ");
const origin = (n) => join(n.place?.name, n.sourceName);
const storyLink = (n) => `#story=${encodeURIComponent(n.url)}`;
// نفس الخبر عند باقي المصادر. الفهرس بيتعمل من جديد لما الأخبار أو الترجمة تتغير بس
let twins = {};
function others(n) {
  if (twins.items !== state.items || twins.off !== state.off || twins.done !== translation.done || twins.on !== translation.on) {
    twins = { items: state.items, off: state.off, done: translation.done, on: translation.on, find: relatedIn(active(state.items), arabicTitle), known: new Map() };
  }
  if (!twins.known.has(n.url)) twins.known.set(n.url, twins.find(n));
  return twins.known.get(n.url);
}
const sizeOf = (title) => (title.length > 95 ? "longer" : title.length > 62 ? "long" : undefined);

/* الأماكن: كل مكان تبع دولة، وكل دولة ليها صورة في places/ */
const countryOf = new Map(PLACES.map(([name, , , country]) => [name, country]));
const codeOf = (n) => countryOf.get(n.place?.name);
let lands = new Map();
loadMap().then(
  ({ countries }) => {
    for (const c of countries) if (c.code && c.name && !lands.has(c.code)) lands.set(c.code, c);
    render();
  },
  () => {},
);
// كود الدولة لو ليها صورة وحدود عندنا
const pictured = (n) => (lands.has(codeOf(n)) ? codeOf(n) : null);
const stamp = (code) => el("img", { class: "stamp", src: `places/${code}.webp`, alt: "", loading: "lazy", decoding: "async", onerror: (e) => e.target.remove() });
const HOME = { lon: 32, lat: 27, size: 16 };
const horizonOf = (n) => (n?.place ? { ...n.place, size: 9, ...lands.get(codeOf(n)), code: codeOf(n) } : HOME);
const dotOf = (n) => (n?.place && lands.get(codeOf(n))?.name !== n.place.name ? [{ ...n.place, cat: n.cat, count: 1 }] : []);
let archived;
const archive = () => (archived ??= store.get("archive", []));
const findStory = (url) =>
  [state.items, state.saved, Object.values(state.topicNews), state.warNews, store.get("alertLog", {}).stories ?? [], store.get("briefToday", {}).items ?? [], store.get("news", {}).items ?? [], archive()]
    .flat(2)
    .find((n) => n.url === url) ?? (state.open?.url === url ? state.open : null);
const active = (items) => items.filter((n) => !state.off.includes(n.source));
const inMain = (items) => (state.cat === "sport" ? items : items.filter((n) => n.cat !== "sport"));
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
// المصادر الأساسية الأول
const feedsNow = () => state.feeds.filter((f) => !state.off.includes(f.id) && (f.alerts || !saving())).sort((a, b) => Boolean(b.alerts) - Boolean(a.alerts));

async function load() {
  if (state.loading) return;
  state.loading = true;
  document.body.classList.add("busy");
  render();
  const fresh = [];
  const feeds = feedsNow();
  const before = state.items;
  let shown = false;
  // المصادر بتوصل مع بعض، فبنقراها واحد ورا التاني والشاشة بترد بينهم
  let line = Promise.resolve();
  const read = (feed, bytes) => {
    const turn = line.then(breathe).then(() => parseFeed(decodeBytes(bytes), feed));
    line = turn.catch(() => {});
    return turn;
  };
  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const items = await read(feed, await fetchFeed(feed.id));
        fresh.push(items);
        state.health[feed.id] = items.length;
        // مفيش أخبار قدامه أو قديمة: دفعة أولى من غير ما نستنى المواقع البطيئة. ولو نزل يقرا، منحركش حاجة تحت إيده
        if (!shown && Date.now() - state.at > 36e5 && fresh.length >= (before.length ? 12 : 2) && $("#news").scrollTop < 40) {
          shown = true;
          state.items = merge([...fresh, before]);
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
  }
  state.loading = false;
  document.body.classList.remove("busy");
  console.info(`news: ${state.items.length} items, ${feeds.filter((f) => state.health[f.id] > 0).length}/${feeds.length} sources`);
  // الأخبار تبان الأول، والحفظ وباقي الحسابات بعدها خطوة خطوة
  render();
  if (items.length) await keep();
  translate();
}

const keep = () =>
  whenIdle(
    () => store.set("news", { at: state.at, items: state.items.slice(0, 300) }),
    () => store.set("health", state.health),
    () => {
      followTopics();
      if (route().view === "topicpage") render();
    },
    () => store.set("warNews", (state.warNews = keepWar(active(state.items), state.warNews))),
    () => archive(),
    () => (archived = keepStories(active(state.items), archive(), arabicTitle)),
    () => store.set("archive", archived),
    () => {
      const main = mainNews(active(state.items), state.alerts);
      app?.setWidget?.(JSON.stringify(widgetData(main.filter(arabicTitle), titleOf, CATEGORIES)));
    },
  );

// اللي قدام المستخدم الأول. والتطبيق لسه بيحمّل: الخبر المفتوح بس
const translate = () => translateAll(state.loading ? [] : [...visible().slice(0, 60), ...active(state.items).slice(0, 200)], [...state.items, ...state.saved, ...briefStories(), ...(state.open ? [state.open] : [])], refresh);

// بيحدث الشاشة من غير ما يقطع على المستخدم وهو بيقرا
function refresh() {
  if (!document.hidden) render();
}

function statusText(count) {
  if (state.loading && !state.items.length) return `بنجيب الأخبار من ${feedsNow().length} مصدر...`;
  if (state.loading) return "بنجيب الجديد...";
  if (state.failed && state.items.length) return `مفيش اتصال. دي آخر أخبار محفوظة، الساعة ${when(state.at)}.`;
  if (state.failed) return "معرفناش نجيب الأخبار. اتأكد من النت ودوس تحديث.";
  if (!count && state.cat === "mine") return "مفيش أخبار من اختياراتك دلوقتي. زود اختيارات من المزيد، أو بص على قسم الكل.";
  if (!count) return state.query ? "مفيش خبر بالكلمة دي." : "مفيش أخبار في القسم ده دلوقتي.";
  return "";
}

/* الأقسام */
const isDark = () => document.documentElement.dataset.theme === "dark";
const colorOf = (cat) => CATEGORIES[cat][isDark() ? "bright" : "tone"];

let sectionScroll = 0;
document.addEventListener("scroll", (e) => e.target.matches?.(".sections") && (sectionScroll = e.target.scrollLeft), true);

function sections(root) {
  const key = `${state.cat}|${filters()}`;
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  requestAnimationFrame(() => {
    root.scrollLeft = sectionScroll;
    const box = root.getBoundingClientRect();
    const mine = $('[aria-pressed="true"]', root)?.getBoundingClientRect();
    if (!mine) return;
    if (mine.left < box.left) root.scrollLeft += mine.left - box.left - 40;
    else if (mine.right > box.right) root.scrollLeft += mine.right - box.right + 40;
  });
  root.replaceChildren(...filters().map((id) => el("button", { "aria-pressed": String(state.cat === id), onclick: () => pickSection(id) }, CATEGORIES[id].name)));
}

function pickSection(id) {
  state.cat = id;
  state.lead = state.land = state.spot = null;
  const box = $("#news");
  const lines = $("#news .lines");
  // الشريط لازق فوق: القسم الجديد يبدأ من أوله
  if (route().view === "news" && box.scrollTop > lines.offsetTop) box.scrollTop = $("#news .hero").offsetHeight;
  render();
}

/* سطر خبر. نفس العنصر بيتستخدم تاني لو مفيش حاجة اتغيرت فيه، عشان الشاشة مترعشش مع كل تحديث */
const rowsMade = new Map();
function row(n, { code = null, place = false } = {}) {
  const title = titleOf(n);
  const count = others(n).length + 1;
  const meta = join(place ? origin(n) : n.sourceName, isTranslated(n) && "مترجم", count > 1 && (count === 2 ? "مصدرين" : `${count} مصادر`), ago(n.date));
  const key = [title, meta, code, isDark(), n.cat].join("|");
  const had = rowsMade.get(n.url);
  if (had?.key === key) return had.node;
  const node = el(
    "a",
    { class: "row", href: storyLink(n) },
    el(
      "span",
      { class: "what" },
      el("span", { class: `title${title.length > 90 ? " long" : ""}`, dir: "auto" }, title),
      el("span", { class: "meta" }, el("b", { style: `color:${colorOf(n.cat)}` }, CATEGORIES[n.cat].name), `، ${meta}`),
    ),
    code && stamp(code),
  );
  if (rowsMade.size > 900) rowsMade.clear();
  rowsMade.set(n.url, { key, node });
  return node;
}

/* بيغيّر المحتوى لو اختلف بس، عشان مكان المستخدم في الصفحة يفضل زي ما هو */
function put(root, nodes) {
  const wanted = new Set(nodes);
  for (const child of [...root.children]) if (!wanted.has(child)) child.remove();
  nodes.forEach((node, i) => root.children[i] !== node && root.insertBefore(node, root.children[i] ?? null));
}

/* سحب بالصباع يمين وشمال أو فوق وتحت */
function onSwipe(root, done) {
  let from = null;
  root.addEventListener("pointerdown", (e) => (from = { x: e.clientX, y: e.clientY }));
  root.addEventListener("pointercancel", () => (from = null));
  window.addEventListener("pointerup", (e) => {
    if (!from) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    from = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > 1.6 * Math.abs(dy)) done(dx > 0 ? "right" : "left", e);
    else if (Math.abs(dy) > 36 && Math.abs(dy) > 1.6 * Math.abs(dx)) done(dy > 0 ? "down" : "up", e);
  });
  // السحبة متتحسبش دوسة على الرابط اللي تحتها
  root.addEventListener("dragstart", (e) => e.preventDefault());
}

/* العنوان مكتوب في السما، والأرض بتبدأ من تحته على طول مهما كان طوله */
function underText(globe, root, bottom) {
  const h = root.clientHeight;
  if (!h) return false;
  const say = $(".say", root);
  const limb = Math.min(h - bottom - 70, Math.max(h * 0.36, say.offsetTop + say.offsetHeight + 18));
  globe.horizon = { limb, aim: limb + Math.max(60, (h - bottom - limb) * 0.6) };
  return true;
}

/* الأخبار: أهم أخبار دلوقتي فوق على الأرض، والباقي تحتها بالوقت */
const hero = new Globe($("#news canvas"), { horizon: { limb: 230, aim: 380 } });
let topKey = "";
let top = [];

function leads(items) {
  const key = `${state.at}|${state.cat}|${state.off}|${items.length}|${items[0]?.url}`;
  if (key === topKey && top.length > 2) return top;
  topKey = key;
  const pool = inMain(items).slice(0, 90).filter(arabicTitle);
  const recent = pool.filter((n) => Date.now() - n.date < 6 * 36e5);
  const placed = (recent.length > 8 ? recent : pool).filter((n) => n.place);
  const picked = [];
  for (const n of pickBrief(placed, arabicTitle, Date.now(), 12)) {
    // في الأقسام العامة كل خبر من دولة، عشان الأرض تلف
    if (picked.length < 4 && (state.cat === "egypt" || state.cat === "us" || !picked.some((x) => codeOf(x) === codeOf(n)))) picked.push(n);
  }
  top = picked.length ? picked : [pool[0] ?? items[0]].filter(Boolean);
  return top;
}

function showLead(n, list) {
  const title = n ? titleOf(n) : statusText(0);
  const { clientWidth, clientHeight } = $("#news .hero");
  const key = JSON.stringify([n?.url, title, n && ago(n.date), list.map((x) => x.url), lands.size, clientWidth, clientHeight, state.size]);
  if (clientHeight && showLead.key === key) return;
  showLead.key = clientHeight ? key : "";
  $("#news .say").replaceChildren(
    ...[
      n && el("span", { class: "spot" }, n.place && icon("pin"), n.place?.name ?? CATEGORIES[n.cat].name),
      el("h1", { dir: "auto", class: sizeOf(title), role: n ? undefined : "status" }, n ? el("a", { href: storyLink(n) }, title) : title),
    ].filter(Boolean),
  );
  $("#news .under").replaceChildren(
    ...(n
      ? [
          el("div", { class: "from" }, el("span", {}, el("b", {}, n.sourceName), el("small", {}, ago(n.date))), el("a", { href: storyLink(n) }, "اقرا الخبر")),
          el("div", { class: "marks" }, list.length > 1 ? list.map((x, i) => el("button", { "aria-label": `الخبر ${i + 1}`, "aria-current": x === n ? "true" : undefined, onclick: () => turn(x) }, el("i"))) : []),
        ]
      : []),
  );
  if (!underText(hero, $("#news .hero"), 120)) return;
  const spots = dotOf(n);
  hero.selected = spots[0]?.name ?? null;
  hero.setSpots(spots);
  const to = horizonOf(n);
  const same = hero.shown === `${n?.url}|${to.code}|${lands.size}`;
  hero.aim(to, !same && !state.loading);
  hero.shown = `${n?.url}|${to.code}|${lands.size}`;
}

function turn(n) {
  state.lead = n.url;
  showLead(n, leads(visible()));
}
onSwipe($("#news .hero"), (way) => {
  if (way !== "left" && way !== "right") return;
  const list = leads(visible());
  const i = Math.max(0, list.findIndex((n) => n.url === state.lead));
  const next = list[i + (way === "right" ? 1 : -1)];
  if (next) turn(next);
});

// صورة ثابتة لدولة، بتتعمل مرة واحدة لكل دولة، ولما المستخدم يقرب منها بس
const strips = new Map();
function strip(code) {
  if (strips.has(code)) return strips.get(code);
  const land = lands.get(code);
  const canvas = el("canvas", { "aria-hidden": "true" });
  const near = new IntersectionObserver(
    (seen) => {
      if (!seen.some((x) => x.isIntersecting)) return;
      near.disconnect();
      new Globe(canvas, { still: true, frame: (w, h) => ({ cx: w * 0.36, cy: h / 2, r: Math.min(1500, (h * 1.05) / (Math.max(1.5, land.size) * (Math.PI / 180))) / 5 }) }).show(land, 5);
    },
    { root: $("#news"), rootMargin: "400px" },
  );
  near.observe(canvas);
  strips.set(code, canvas);
  return canvas;
}

function showLand(code) {
  state.cat = "all";
  state.land = lands.get(code);
  state.spot = null;
  map.wanted = true;
  if (route().view === "map") render();
  else location.hash = "map";
}

const blocksMade = new Map();
function landBlock(code, items) {
  const key = [stories(items.length), ...items.slice(0, 2).map((n) => n.url + titleOf(n))].join("|");
  if (blocksMade.get(code)?.key !== key) blocksMade.set(code, { key, node: makeBlock(code, items) });
  return blocksMade.get(code).node;
}

function makeBlock(code, items) {
  return el(
    "section",
    { class: "land" },
    el("button", { class: "strip", style: "width:100%;text-align:start", onclick: () => showLand(code) }, strip(code), el("span", {}, el("b", {}, lands.get(code).name), stories(items.length))),
    items.slice(0, 2).map((n) => el("a", { class: "brisk title", href: storyLink(n), dir: "auto" }, titleOf(n))),
  );
}

const ONE_LAND = ["egypt", "us"];
const BLOCKS_AT = [4, 11, 19];

// أول الشاشة بس، والباقي لما المستخدم ينزل
const FEW = 30;
const MANY = 110;
let rowsNow = FEW;
$("#news").addEventListener("scroll", ({ target: box }) => {
  if (rowsNow === MANY || box.scrollHeight - box.scrollTop - box.clientHeight > 1800) return;
  rowsNow = MANY;
  renderNews();
}, { passive: true });

function feed(items) {
  const shown = items.slice(0, rowsNow);
  const groups = new Map();
  if (!ONE_LAND.includes(state.cat) && state.cat !== "sport" && lands.size) {
    for (const n of inMain(items)) {
      const code = codeOf(n);
      if (lands.has(code)) groups.set(code, [...(groups.get(code) ?? []), n]);
    }
  }
  const big = [...groups].filter(([, list]) => list.length > 3).sort((a, b) => b[1].length - a[1].length).slice(0, BLOCKS_AT.length);
  const inBlocks = new Set(big.flatMap(([, list]) => list.slice(0, 2)));
  const out = [];
  const near = [];
  let count = 0;
  for (const n of shown) {
    if (inBlocks.has(n)) continue;
    const at = BLOCKS_AT.indexOf(count);
    if (at >= 0 && big[at]) out.push(landBlock(...big[at]));
    // صورة الدولة متتكررش ورا بعضها
    const code = ONE_LAND.includes(state.cat) ? null : pictured(n);
    out.push(row(n, { code: code && !near.slice(-4).includes(code) ? code : null }));
    near.push(code);
    count++;
  }
  return out;
}

function renderNews() {
  const items = visible();
  const list = leads(items);
  const lead = list.find((n) => n.url === state.lead) ?? list[0];
  state.lead = lead?.url ?? null;
  sections($("#news .lines"));
  showLead(lead, list);
  renderRates();
  // اللي فوق ومعاه نفس الخبر عند باقي المصادر: بيتقروا من صفحة الخبر
  const told = new Set(list.flatMap((n) => [n, ...others(n)]).map((n) => n.url));
  const rest = items.filter((n) => !told.has(n.url));
  $("#news .fresh").hidden = !items.length;
  $("#news .status").textContent = statusText(items.length) || `اتحدثت ${ago(state.at)}`;
  const key = JSON.stringify([state.cat, isDark(), lands.size, Math.floor(Date.now() / 6e4), rest.slice(0, rowsNow).map((n) => [n.url, titleOf(n)])]);
  if (renderNews.key === key) return;
  renderNews.key = key;
  put($("#news .rows"), feed(rest));
}

/* الأسعار: في قسم الاقتصاد بس */
let askedRates = 0;

function renderRates() {
  const box = $("#news .rates");
  const wanted = state.cat === "economy";
  box.hidden = !wanted || !state.rates.length;
  if (wanted && Date.now() - askedRates > 5 * 6e4) {
    askedRates = Date.now();
    loadRates().then((rates) => {
      state.rates = rates;
      if (route().view === "news") renderRates();
    });
  }
  if (box.hidden) return;
  const source = (name, url) => el("a", { href: url, target: "_blank", rel: "noopener noreferrer", dir: "ltr" }, name);
  box.replaceChildren(
    el("div", { class: "across" }, state.rates.map(([name, value, unit]) => el("div", {}, el("span", {}, name), el("b", {}, money(value, value < 1000 ? 2 : 0)), el("small", {}, unit)))),
    el("p", { class: "note" }, "سعر عالمي تقريبي محسوب بالجنيه، وسعر الصاغة والبنوك بيختلف. المصدر: ", source("Rates By Exchange Rate API", "https://www.exchangerate-api.com"), "، ", source("xaus.com", "https://xaus.com"), "."),
  );
}

/* الخريطة */
const drawer = () => $("#map").dataset.drawer;
const map = new Globe($("#map canvas"), {
  frame(w, h) {
    const under = drawer() === "low" ? 190 : h * 0.44;
    const room = Math.min(w, h - under - 128);
    return { cx: w / 2, cy: 128 + (h - under - 128) / 2, r: room * 0.47, room };
  },
  onPick(name) {
    state.spot = name;
    state.land = null;
    renderMap();
    map.focus(name);
    $("#map .rows").scrollTop = 0;
  },
  // دوسة على الدولة بتجيب أخبارها، ودوسة على البحر بترجع كل الأخبار
  onCountry(country) {
    const land = country?.code && country.name ? country : null;
    if (!land && !state.land && !state.spot) return;
    state.land = land;
    state.spot = null;
    renderMap();
    $("#map .rows").scrollTop = 0;
    if (land) map.visit(land);
  },
});
map.onZoom = (zoom, max) => {
  $("#map [data-zoom=in]").disabled = zoom >= max;
  $("#map [data-zoom=out]").disabled = zoom <= 1;
};

map.onSize = () => map.wanted && renderMap();

function setDrawer(size) {
  const before = drawer();
  $("#map").dataset.drawer = size;
  if ((before === "low") === (size === "low")) return;
  map.resize();
  if (state.land) map.visit(state.land);
}
const STEPS = ["low", "half", "tall"];
const moveDrawer = (by) => setDrawer(STEPS[Math.max(0, Math.min(2, STEPS.indexOf(drawer()) + by))]);

// خريطة الحروب بتجمع آخر 7 أيام، وباقي الأقسام أخبارها الحالية
const onMap = () => (state.cat === "war" ? merge([visible(), state.warNews.filter((n) => !state.off.includes(n.source))]) : visible());

function hotPlaces(spots) {
  const box = $("#map .heat");
  box.hidden = state.cat !== "war" || !spots.length || Boolean(state.land);
  if (box.hidden) return;
  const top = [...spots].sort((a, b) => b.count - a.count).slice(0, 8);
  box.replaceChildren(
    el("p", { class: "meta" }, "الأماكن الأكتر ذكراً في أخبار الحروب، آخر 7 أيام"),
    el("div", { class: "across" }, top.map((s) => el("button", { "aria-pressed": String(s.name === state.spot), onclick: () => map.onPick(s.name) }, s.name, el("b", {}, String(s.count))))),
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

function follows(name) {
  const { places } = state.alerts;
  const on = places.includes(name);
  return el("button", { class: "pill", "aria-pressed": String(on), onclick: () => setAlerts({ places: on ? places.filter((x) => x !== name) : [...places, name] }) }, on ? "بتتابعها" : "تابعها");
}

function renderHere(items) {
  const name = state.land?.name ?? state.spot;
  const code = state.land?.code ?? countryOf.get(state.spot);
  const all = state.cat === "all" ? "العالم دلوقتي" : CATEGORIES[state.cat].heading;
  $("#map .here").replaceChildren(
    ...[
      name && lands.has(code) && stamp(code),
      el("div", {}, el("h1", {}, name ?? all), el("span", { class: "meta" }, items.length ? stories(items.length) : "مفيش أخبار")),
      name && countryOf.has(name) && follows(name),
      name && el("button", { class: "round", "aria-label": "كل العالم", onclick: () => map.onCountry(null) }, icon("close")),
    ].filter(Boolean),
  );
}

function renderMap() {
  const everywhere = onMap();
  const here = state.land ? (n) => codeOf(n) === state.land.code : state.spot ? (n) => n.place?.name === state.spot : (n) => state.cat !== "all" || n.place;
  const items = everywhere.filter(here);
  sections($("#map .pills"));
  renderHere(items);
  $("#map .status").textContent = (state.land || state.spot) && !items.length && !state.loading ? "مفيش أخبار عنها دلوقتي في القسم ده. جرّب قسم الكل، أو دوس على دولة تانية." : items.length ? "" : statusText(0);
  put($("#map .rows"), items.slice(0, 80).map((n) => row(n, { place: !state.spot })));
  const spots = spotsOf(everywhere).map((s) => (state.cat === "war" ? { ...s, heat: true } : s));
  const drawn = JSON.stringify(spots);
  if (drawn !== map.drawn) map.setSpots(spots);
  map.drawn = drawn;
  map.selected = state.spot;
  map.land = state.land?.code ?? countryOf.get(state.spot) ?? null;
  map.draw();
  hotPlaces(spots);
  // جاي من صفحة تانية على دولة بعينها
  if (map.wanted && state.land && map.size) {
    map.wanted = false;
    map.zoom = 1;
    map.visit(state.land);
  }
}

/* موجز الصبح: 5 أخبار ملء الشاشة، والأرض بتلف من بلد لبلد */
const far = new Globe($("#brief canvas"), { horizon: { limb: 320, aim: 480 } });
function briefStories() {
  const sent = store.get("briefToday", {});
  return sent.day === dayKey(Date.now()) ? sent.items : pickBrief(mainNews(active(state.items), state.alerts).filter(arabicTitle), arabicTitle);
}

const ORDER = ["الخبر الأول", "الخبر التاني", "الخبر التالت", "الخبر الرابع", "الخبر الخامس"];
const linesOf = (list) => list.map((n, i) => ({ title: titleOf(n), text: `${ORDER[i]}، من ${n.sourceName}. ${titleOf(n)}. ${summaryOf(n)}` }));

let spoken = null; // قراءة الموجز، عشان الشاشة تمشي مع الصوت
const briefPlaying = () => Boolean(spoken) && speech.queue === spoken && speech.index >= 0;

function listenBrief(list) {
  if (briefPlaying()) return stopSpeaking();
  spoken = linesOf(list);
  listenTo(spoken, state.slide);
}

function slideBy(by) {
  const list = briefStories();
  const next = Math.max(0, Math.min(list.length - 1, state.slide + by));
  if (next === state.slide) return;
  state.slide = next;
  if (briefPlaying()) speak(spoken, next);
  renderBrief();
}
$("#brief .before").addEventListener("click", () => slideBy(-1));
$("#brief .after").addEventListener("click", () => slideBy(1));
onSwipe($("#brief"), (way) => (way === "right" ? slideBy(1) : way === "left" && slideBy(-1)));

function renderBrief(listenNow) {
  const list = briefStories();
  if (translateFirst(...list)) translate();
  state.slide = Math.min(state.slide, Math.max(0, list.length - 1));
  const n = list[state.slide];
  const title = n ? titleOf(n) : statusText(0) || "لسه مفيش أخبار كفاية للموجز.";
  const text = n ? summaryOf(n) : "";
  const talking = briefPlaying() && !speech.waiting;
  $("#brief .marks").replaceChildren(...list.map((x, i) => el("button", { class: i <= state.slide ? "on" : undefined, "aria-label": `الخبر ${i + 1}`, "aria-current": i === state.slide ? "true" : undefined, onclick: () => slideBy(i - state.slide) }, el("i"))));
  $("#brief .bar").replaceChildren(
    ...[
      el("div", {}, el("strong", {}, "موجز النهارده"), el("span", {}, day(Date.now()))),
      talking && el("button", { class: "pill speed", "aria-label": `الصوت والسرعة، ${speedText()}`, onclick: () => voiceSheet() }, speedText()),
      canSpeak && n && el("button", { class: "pill", "aria-label": briefPlaying() ? "وقّف القراءة" : undefined, onclick: () => listenBrief(list) }, icon(briefPlaying() ? "stop" : "listen"), talking ? null : briefPlaying() ? "بيجهز" : "اسمعه"),
    ].filter(Boolean),
  );
  $("#brief .say").replaceChildren(...[n && el("span", { class: "number", "aria-hidden": "true" }, String(state.slide + 1)), el("h1", { dir: "auto", class: sizeOf(title), "aria-live": "polite" }, title)].filter(Boolean));
  $("#brief .under").replaceChildren(
    ...(n ? [text && el("p", { dir: "auto" }, text), el("span", { class: "meta" }, join(origin(n), others(n).length > 0 && `ومعاه ${others(n).length === 1 ? "مصدر تاني" : `${others(n).length} مصادر`}`, ago(n.date))), el("a", { class: "wide", href: storyLink(n) }, "اقرا الخبر كامل")].filter(Boolean) : []),
  );
  $("#brief .before").disabled = !state.slide;
  $("#brief .after").disabled = state.slide >= list.length - 1;
  // شاشة صغيرة وخط كبير: العنوان أهم من الملخص
  const under = $("#brief .under");
  const say = $("#brief .say");
  const crowded = () => say.offsetHeight > 0 && say.offsetTop + say.offsetHeight + 40 > under.offsetTop;
  if (crowded()) $("p", under)?.remove();
  if (crowded()) $(".number", say)?.remove();
  const bottom = 100 + under.offsetHeight;
  $("#brief").style.setProperty("--dim", `${bottom + 64}px`);
  if (underText(far, $("#brief"), bottom)) {
    const spots = dotOf(n);
    const to = horizonOf(n);
    const shown = `${n?.url}|${to.code}|${lands.size}`;
    far.selected = spots[0]?.name ?? null;
    far.setSpots(spots);
    far.aim(to, far.shown !== shown);
    far.shown = shown;
  }
  if (!listenNow) return;
  location.replace("#brief");
  state.slide = 0;
  if (canSpeak && list.length && !briefPlaying()) listenBrief(list);
}

/* صفحة الخبر */
let placeShown = "";
function showPlace(n) {
  const code = codeOf(n);
  const key = `${n.url}|${lands.size}`;
  if (placeShown === key) return;
  placeShown = key;
  const canvas = el("canvas", { "aria-hidden": "true" });
  $("#story .place").replaceChildren(canvas, ...(n.place ? [el("span", { class: "where" }, icon("pin"), n.place.name)] : []));
  const still = new Globe(canvas, { still: true, horizon: { limb: 32, aim: 186 } });
  still.selected = dotOf(n)[0]?.name ?? null;
  still.setSpots(dotOf(n));
  still.aim(n.place ? { ...horizonOf(n), code } : HOME, false);
}

const openPage = (n, arabic) => {
  if (app?.openArticle) app.openArticle(n.url, n.lang !== "ar", arabic, readingZoom());
  else open(n.url, "_blank", "noopener,noreferrer");
};

const WHY = {
  paid: (n) => `المقال ده باشتراك على موقع ${n.sourceName}، فبيتقري من هناك.`,
  own: (n) => `${n.sourceName} بيتقري من صفحته الأصلية.`,
  offline: () => "مفيش نت دلوقتي. لما يرجع جرّب تاني.",
  short: (n) => `${n.sourceName} مش بيدّي المقال كامل بره صفحته، أو الخبر ده قصير أصلاً.`,
  closed: (n) => `معرفناش نجيب المقال من ${n.sourceName}. جرّب تاني، أو افتح صفحته.`,
  failed: (n) => `معرفناش نجيب المقال من ${n.sourceName}. جرّب تاني، أو افتح صفحته.`,
};

function failedBox(n, art) {
  const again = ["offline", "closed", "failed"].includes(art.reason);
  return el(
    "div",
    { class: "box" },
    el("p", {}, (WHY[art.reason] ?? WHY.failed)(n)),
    el("button", { class: "wide", onclick: () => openPage(n, translation.on) }, "افتح الصفحة الأصلية"),
    again && el("button", { class: "wide second", onclick: () => (retryArticle(n), render()) }, "جرّب تاني"),
  );
}

const canRead = (n) => state.feeds.find((f) => f.id === n.source)?.reader !== false;

function renderStory(url) {
  const n = findStory(url);
  if (!n) return location.replace("#news");
  const reopened = state.open?.url === url;
  if (!reopened) {
    state.original = state.reporting = false;
    forgetText();
    $("#story").scrollTop = 0;
    $("#story .done i").style.width = 0;
  }
  state.open = n;
  const english = n.lang !== "ar";
  if (!reopened && english && translation.on) {
    if (translation.state !== "ready") startTranslation();
    translateFirst(n);
    translate();
  }
  applyReading(isDark());
  showPlace(n);
  const isOpen = () => route().view === "story" && route().url === url && !document.hidden;
  const art = articleOf(n, canRead(n), () => isOpen() && render());
  // الإنجليزي بيتعرض بالعربي لو الترجمة جاهزة والمستخدم مختارش الأصل
  const translated = english && Boolean(app?.startTranslator) && translation.on && translation.state === "ready" && !state.original;
  const title = !english || translated ? titleOf(n) : n.title;
  const age = n.date && Date.now() - n.date > 20 * 36e5 ? day(n.date) : ago(n.date);
  const [name, text] = [n.sourceName, join(age, art.words > 0 && readingTime(art.words))];
  $("#story header").replaceChildren(
    ...[
      el("span", { class: "kind" }, CATEGORIES[n.cat].name),
      el("h1", { dir: "auto", class: sizeOf(title) }, title),
      el("div", { class: "by" }, el("i", { "aria-hidden": "true" }, name.replace(/^ال/, "")[0]), el("div", {}, el("b", {}, name), el("span", {}, text))),
      english && translation.on && translation.state === "ready" && app?.startTranslator &&
        el(
          "div",
          { class: "choice" },
          [["عربي", false], ["English", true]].map(([label, original]) => el("button", { "aria-pressed": String(state.original === original), onclick: () => ((state.original = original), render()) }, label)),
        ),
    ].filter(Boolean),
  );
  renderText(n, art, { translated, note: english ? translationNote(translated) : null, failed: art.state === "failed" ? failedBox(n, art) : null, isOpen });
  renderRest(n, art);
  renderTools(n);
}

function renderRest(n, art) {
  const same = others(n);
  const also = active(state.items).filter((x) => x.url !== n.url && x.cat === n.cat && !same.includes(x)).slice(0, 5);
  const key = JSON.stringify([n.url, art.state, state.reporting, isDark(), same.map(titleOf), also.map(titleOf)]);
  if (renderRest.key === key) return;
  renderRest.key = key;
  $("#story .rest").replaceChildren(
    ...[
      art.state === "ready" && el("section", { class: "box" }, el("p", {}, el("b", {}, `المقال من ${n.sourceName}.`), " كل الحقوق للموقع اللي نشره."), el("button", { class: "wide", onclick: () => openPage(n, translation.on) }, "افتح الصفحة الأصلية")),
      same.length > 0 && el("section", {}, el("h2", {}, "نفس الخبر عند مصادر تانية"), same.map((x) => row(x))),
      tale(n),
      also.length > 0 && el("section", {}, el("h2", {}, "أخبار تانية في نفس القسم"), also.map((x) => row(x))),
      report(n),
    ].filter(Boolean),
  );
}

function translationNote(translated) {
  if (translated) return el("p", { class: "note", style: "font:500 calc(16px * var(--t))/1.5 var(--ui);word-spacing:.16em" }, "الترجمة من Google Translate وممكن تغلط. دوس على أي فقرة تشوف أصلها.");
  if (state.original || !app?.startTranslator) return null;
  if (!translation.on) return el("div", { class: "box" }, el("p", {}, "الترجمة مقفولة."), el("button", { class: "wide", onclick: translateNow }, "شغّلها وترجم المقال"));
  if (translation.state === "downloading") return el("p", { class: "box" }, "بننزّل ملف الترجمة، حوالي 30 ميجا مرة واحدة. المقال هيتترجم لوحده لما يخلص.");
  return el("div", { class: "box" }, el("p", {}, "الترجمة محتاجة ملف حوالي 30 ميجا بينزل مرة واحدة."), el("button", { class: "wide", onclick: translateNow }, "نزّله وترجم المقال"));
}

function listenStory(n) {
  if (speech.index >= 0) return stopSpeaking();
  const art = articleOf(n, canRead(n), () => {});
  const english = n.lang !== "ar";
  const title = arabicTitle(n);
  const parts = spokenText(art, english);
  const body = parts.length ? parts : [{ text: english && !isTranslated(n) ? "" : summaryOf(n) }].filter((x) => x.text);
  const lines = [title && { text: title }, ...body].filter(Boolean).map((x) => ({ ...x, title: title ?? n.title }));
  if (lines.length) listenTo(lines);
}

function renderTools(n) {
  const isSaved = state.saved.some((x) => x.url === n.url);
  const playing = speech.index >= 0;
  const tool = (id, label, onclick, props = {}) => el("button", { onclick, ...props }, typeof id === "string" ? icon(id) : id, el("span", {}, label));
  $("#tools").replaceChildren(
    ...[
      tool("leave", "رجوع", () => leave("#news")),
      // وهو بيسمع، مكان "الخط" بيبقى للصوت والسرعة
      playing
        ? tool(el("span", { class: "letters speed", "aria-hidden": "true" }, speedText()), "السرعة", () => voiceSheet())
        : tool(el("span", { class: "letters", "aria-hidden": "true" }, "أ", el("small", {}, "أ")), "الخط", () => readingSheet(isDark())),
      canSpeak && (n.lang === "ar" || isTranslated(n)) && tool(playing ? "stop" : "listen", !playing ? "اسمع" : speech.waiting ? "بيجهز" : "وقّف", () => listenStory(n)),
      tool("save", isSaved ? "محفوظ" : "احفظ", () => toggleSaved(n), { "aria-pressed": String(isSaved) }),
      tool("share", "شارك", () => shareSheet(n)),
    ].filter(Boolean),
  );
}

function shareSheet(n) {
  const go = (action) => () => {
    closeSheet();
    action(n);
  };
  openSheet("شارك الخبر", el("button", { class: "wide", onclick: go(share) }, "ابعت الرابط"), el("button", { class: "wide second", onclick: go(shareImage) }, "ابعته صورة"));
}

const readDone = () => {
  const box = $("#story");
  const text = $("#story .text");
  const end = text.offsetTop + text.offsetHeight - box.clientHeight + 100;
  $("#story .done i").style.width = `${Math.max(0, Math.min(100, (box.scrollTop / Math.max(1, end)) * 100))}%`;
};
$("#story").addEventListener("scroll", readDone, { passive: true });

/* قصة الخبر يوم بيوم، من الأخبار اللي التطبيق شافها قبل كده */
function tale(n) {
  const days = timeline(n, archive().filter((x) => !state.off.includes(x.source)), arabicTitle);
  if (!days.length) return null;
  return el(
    "section",
    { class: "tale" },
    el("h2", {}, "القصة من أولها"),
    days.map(({ day: date, stories: list }) =>
      el(
        "div",
        {},
        el("time", {}, dayName(date)),
        el("span", {}, list.map((x) => (x.url === n.url ? el("span", { class: "title this", dir: "auto" }, titleOf(x)) : el("a", { href: storyLink(x) }, el("span", { class: "title", dir: "auto" }, titleOf(x)), el("span", { class: "meta" }, x.sourceName))))),
      ),
    ),
    el("p", { class: "note" }, "الأخبار دي متجمعة أوتوماتيك من الكلام المشترك في العناوين، فممكن يدخل فيها خبر ملوش علاقة."),
  );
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
    state.reporting && el("div", { class: "options" }, MISTAKES.map((mistake) => el("a", { href: mail(mistake) }, mistake))),
  );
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
  const data = await shareCard({ title, source: n.sourceName, cat: n.cat, place: horizonOf(n), name: n.place?.name });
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
const backButton = (home) => el("button", { class: "round", "aria-label": "رجوع", onclick: () => leave(home) }, icon("leave"));

const line = (id, name, text, props = {}, end = icon("next")) =>
  el(props.href ? "a" : props.onclick ? "button" : "div", { class: "item", ...props }, id && el("i", { "aria-hidden": "true" }, icon(id)), el("div", {}, el("div", { class: "name" }, name), text && el("div", { class: "meta" }, text)), end);

const setting = (id, name, text, on, onclick) => line(id, name, text, {}, el("button", { class: "switch", role: "switch", "aria-checked": String(on), "aria-label": name, onclick }));

function topicLines() {
  return state.topics.map((topic) => {
    const news = state.topicNews[topic] ?? [];
    return line("topic", topic, news.length ? `${stories(news.length)}، آخرهم ${ago(news[0].date)}` : "مفيش أخبار لسه", { href: `#topic=${encodeURIComponent(topic)}` });
  });
}

function renderSaved() {
  const root = $("#saved");
  const top = root.scrollTop;
  const typed = $("#topic")?.value ?? "";
  const form = el(
    "form",
    {
      class: "add",
      onsubmit(e) {
        e.preventDefault();
        const topic = $("#topic").value;
        $("#topic").value = "";
        follow(topic);
      },
    },
    el("input", { id: "topic", placeholder: "السودان، الدهب...", "aria-label": "موضوع جديد", autocomplete: "off", maxlength: "40" }),
    el("button", { class: "wide" }, "تابع"),
  );
  root.replaceChildren(
    backButton("#more"),
    el("h1", {}, "المحفوظ"),
    state.saved.length ? el("div", {}, state.saved.map((n) => row(n, { code: pictured(n) }))) : el("p", { class: "status" }, "افتح أي خبر ودوس \"احفظ\" تحت، وهتلاقيه هنا."),
    el("h2", {}, "مواضيع بتابعها"),
    el("p", { class: "note", style: "margin-bottom:10px" }, "اكتب موضوع، وكل أخباره هتتجمع هنا بالوقت."),
    form,
    ...topicLines(),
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
    el("p", { class: "status" }, news.length ? `${stories(news.length)} من آخر 30 يوم، الأحدث الأول.` : "مفيش أخبار عن الموضوع ده لسه. هتظهر هنا أول ما تنزل."),
    el("button", { class: "wide second", onclick: () => (followed ? unfollow(topic) : follow(topic)) }, followed ? "بطّل متابعة" : "تابع الموضوع"),
    el("div", {}, news.map((n) => row(n, { place: true }))),
  );
}

/* البحث: دول وأخبار */
function renderSearch() {
  const query = state.query.trim();
  const q = norm(query);
  const found = q ? visible(query) : [];
  const names = [...lands.values()].filter((c) => (q ? norm(c.name).includes(q) || norm(c.name).replace(/^ال/, "").startsWith(q.replace(/^ال/, "")) : FAMOUS.includes(c.name) || c.code === "egypt")).slice(0, 12);
  $("#search .found").replaceChildren(
    ...[
      names.length > 0 && el("div", { class: "across lands" }, names.map((c) => el("button", { onclick: () => showLand(c.code) }, stamp(c.code), c.name))),
      query.length > 1 && el("button", { class: "wide second", style: "margin:12px 0 4px", onclick: () => (state.topics.includes(query) ? (location.hash = `topic=${encodeURIComponent(query)}`) : follow(query)) }, state.topics.includes(query) ? `افتح موضوع «${query}»` : `تابع موضوع «${query}»`),
      q && !found.length && el("p", { class: "status", role: "status", style: "padding-top:14px" }, "مفيش خبر بالكلمة دي."),
      !q && el("p", { class: "note", style: "padding-top:14px" }, "اكتب بلد أو كلمة من الخبر أو اسم المصدر."),
      el("div", {}, found.slice(0, 60).map((n) => row(n, { code: pictured(n) }))),
    ].filter(Boolean),
  );
}

/* السماع */
function listen() {
  if (speech.index >= 0) return stopSpeaking();
  const items = [...leads(visible()), ...visible()].filter((n, i, all) => arabicTitle(n) && all.indexOf(n) === i).slice(0, 15);
  if (items.length) listenTo(items.map((n) => ({ title: titleOf(n), text: `${n.sourceName}. ${titleOf(n)}.` })));
}

function renderPlayer() {
  const item = speech.queue[speech.index];
  const { view } = route();
  // الموجز وصفحة الخبر فيهم زرار الوقف بتاعهم
  $("#player").hidden = (!item && !speech.error) || (item && (view === "story" || (view === "brief" && briefPlaying())));
  $("#player p").textContent = !item ? speech.error : speech.waiting ? "الصوت بيجهز…" : item.title;
  $("#player .speed").textContent = speedText();
  $("#player .speed").hidden = !item;
  $("#player [data-play=next]").hidden = !item || speech.index >= speech.queue.length - 1;
}
on("speaking", () => {
  renderPlayer();
  const { view, url } = route();
  if (view === "story") {
    markSpoken();
    const n = findStory(url);
    if (n) renderTools(n);
  }
  if (view === "more") renderMore();
  if (view === "brief") {
    if (briefPlaying()) state.slide = speech.index;
    renderBrief();
  }
});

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
    el("div", { class: "wrap" }, SECTIONS.map((id) => chip(CATEGORIES[id].name, topics.includes(id), () => setAlerts({ topics: flip(topics, id) })))),
    el("h2", {}, "بلاد عاوز تتابعها"),
    el("div", { class: "wrap" }, [...new Set([...FAMOUS, ...places])].map((name) => chip(name, places.includes(name), () => flipPlace(name)))),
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
          setting("bell", "الأخبار المهمة من اختياراتك", "خبر واحد في الساعة بالكتير، ومن غير إزعاج بالليل.", alerts.on, () => (alerts.on ? setAlerts({ on: false }) : askFor("alerts"))),
          setting("sun", "موجز الصبح", "إشعار واحد كل يوم بأهم 5 أخبار.", brief.on, () => (brief.on ? setBrief({ on: false }) : askFor("brief"))),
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
  sectionScroll = 0;
  state.lead = null;
  location.replace("#news");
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
  const across = $("#more .keep")?.scrollLeft ?? 0;
  const { alerts } = state;
  const keep = state.saved.slice(0, 12).map((n) => el("a", { href: storyLink(n) }, pictured(n) ? stamp(pictured(n)) : el("span", { class: "blank" }, CATEGORIES[n.cat].name), el("span", { class: "title", dir: "auto" }, titleOf(n))));
  const parts = [
    el("div", { class: "head" }, el("h1", {}, "المحفوظ"), el("a", { href: "#saved" }, "الكل")),
    state.saved.length ? el("div", { class: "across keep" }, keep) : el("p", { class: "status" }, "افتح أي خبر ودوس \"احفظ\" تحت، وهتلاقيه هنا."),
    line("topic", "مواضيع بتابعها", state.topics.length ? join(...state.topics) : "اكتب موضوع وتابع كل أخباره", { href: "#saved" }),
    el("h2", {}, "الإعدادات"),
    line("heart", "اختياراتك", join(...alerts.topics.map((id) => CATEGORIES[id].name), ...alerts.places) || "لسه مخترتش حاجة", { href: "#welcome" }),
    app?.enableAlerts && setting("bell", "إشعارات الأخبار المهمة", "من اختياراتك، خبر واحد في الساعة بالكتير، ومن غير إزعاج بالليل. بيستهلك حوالي 10 ميجا نت في اليوم.", alerts.on, () => (alerts.on ? setAlerts({ on: false }) : askFor("alerts"))),
    state.alertsBlocked && el("p", { class: "note" }, "الإشعارات مقفولة من إعدادات الموبايل. ", el("button", { class: "link", onclick: () => app.openNotificationSettings() }, "افتح الإعدادات")),
    app?.enableAlerts && setting("sun", "موجز الصبح", "إشعار واحد كل يوم بأهم 5 أخبار، وبيوصل خلال نص ساعة تقريباً من المعاد.", state.brief.on, () => (state.brief.on ? setBrief({ on: false }) : askFor("brief"))),
    state.brief.on && app?.enableAlerts && briefHour(),
    app?.canPinWidget?.() && line("grid", "ويدجت الأخبار", "ضيف آخر الأخبار على شاشة الموبايل الرئيسية", { onclick: () => app.pinWidget() }),
    el("div", { class: "item stack" }, el("i", { "aria-hidden": "true" }, icon("size")), el("div", {}, el("div", { class: "name" }, "حجم خط التطبيق"), el("div", { class: "meta" }, "خط المقال نفسه بيتغير من صفحة الخبر")), el("div", { class: "choice" }, SIZES.map(([name, size]) => el("button", { "aria-pressed": String(state.size === size), onclick: () => setSize(size) }, name)))),
    canSpeak && line("listen", "صوت قراية الأخبار", voiceText(), { onclick: () => voiceSheet() }),
    setting("moon", "الوضع الليلي", "", isDark(), actions.theme),
    app?.startTranslator && setting("talk", "ترجمة الأخبار الإنجليزي", translationText(), translation.on, () => (setTranslation(!translation.on), render(), translate())),
    app?.startTranslator && translation.on && ["waiting", "failed"].includes(translation.state) && el("button", { class: "wide second", onclick: translateNow }, "نزّل ملف الترجمة دلوقتي"),
    setting("data", "توفير النت", `على باقة الموبايل بيجيب من ${state.feeds.filter((f) => f.alerts).length} مصدر أساسي بس، والإشعارات بتتفحص كل ساعتين. على الواي فاي كل حاجة بترجع كاملة.`, state.saver, () => ((state.saver = !state.saver), store.set("saver", state.saver), render(), state.saver || load())),
    line("source", "الأخبار دي جاية منين؟", `${state.feeds.length - state.off.length} مصدر شغالين من ${state.feeds.length}`, { href: "#sources" }),
    line("share", "شارك التطبيق", "ابعت رابط التحميل لصحابك على واتساب أو أي تطبيق", { onclick: shareApp }),
    el(
      "section",
      { class: "legal" },
      el("h2", {}, "الخصوصية"),
      el("p", {}, "التطبيق مش بيطلب تسجيل، واختياراتك والأخبار المحفوظة على موبايلك بس، وبيتمسحوا مع التطبيق."),
      el("p", {}, "الموبايل بيتصل بمواقع الأخبار مباشرة، فكل موقع بيشوف عنوان الإنترنت بتاعك زي أي زيارة عادية."),
      el("p", {}, "الترجمة بتحصل على الموبايل والنصوص مش بتتبعت لحد، بس أداة الترجمة من جوجل بتبعتلها بيانات تشغيل زي نوع الموبايل وسرعة الأداء ورقم تثبيت عشوائي."),
      el("p", {}, "لما تفتح خبر، الموبايل بيجيب صفحة المقال من موقعها ويعرض كلامها وصورها بتصميم التطبيق. الموقع بيشوف الزيارة، والمقال مش بيتبعت لحد تاني."),
      app?.speak && el("p", {}, "صوت المذيع والمذيعة بيشتغل على الموبايل نفسه، والنص مش بيتبعت لحد. ملفه بينزل مرة واحدة من صفحة المشروع على GitHub. لو اخترت صوت الموبايل، ده تبع إعدادات الموبايل وممكن يستخدم النت."),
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
  if ($("#more .keep")) $("#more .keep").scrollLeft = across;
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
    backButton("#more"),
    el("h1", {}, "الأخبار دي جاية منين؟"),
    el(
      "div",
      { class: "intro" },
      el("p", {}, `التطبيق بيقرا الأخبار من ${state.feeds.length} مصدر عن طريق RSS، ودي قايمة عناوين كل موقع بينشرها بنفسه. العنوان والملخص بتوع المصدر زي ما هما.`),
      el("p", {}, "لما تفتح خبر، التطبيق بيجيب المقال من موقعه ويعرضه بشكل مريح للقراءة، ومعاه اسم الموقع وزرار يفتح صفحته الأصلية. ولو الموقع باشتراك أو مش سامح، بيتقري من صفحته هو."),
      el("p", {}, "القسم ومكان الخبر على الخريطة بيتحددوا لوحدهم من كلمات العنوان، فممكن يغلطوا أحياناً."),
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
            { class: "item" },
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
    $("#views").inert = $("#tabs").inert = $("#tools").inert = true;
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
  const name = OLD_NAMES[hash] ?? hash;
  return { view: PAGES.includes(name) ? name : "news" };
}

function render() {
  const { view, url, topic, listenNow } = route();
  document.body.dataset.view = view;
  if (view !== "story") delete document.body.dataset.paper;
  $("#tabs").hidden = !state.welcomed || view === "story" || view === "search";
  $("#tools").hidden = view !== "story";
  $$(".view").forEach((v) => (v.hidden = v.id !== view));
  const tab = { sources: "more", welcome: "more", topicpage: "more", saved: "more" }[view] ?? view;
  $$("#tabs button").forEach((b) => (b.dataset.view === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  if (view === "news") renderNews();
  else if (view === "map") renderMap();
  else if (view === "brief") renderBrief(listenNow);
  else if (view === "more") renderMore();
  else if (view === "saved") renderSaved();
  else if (view === "topicpage") renderTopic(topic);
  else if (view === "welcome") renderWelcome();
  else if (view === "search") renderSearch();
  else if (view === "sources") renderSources();
  else renderStory(url);
  renderPlayer();
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

const systemDark = matchMedia("(prefers-color-scheme: dark)");
const actions = {
  refresh: load,
  listen,
  leave: () => leave("#news"),
  search: () => (location.hash = "search"),
  theme() {
    const theme = isDark() ? "light" : "dark";
    store.set("theme", theme);
    setTheme(theme);
    render();
  },
};

document.documentElement.style.setProperty("--t", state.size);
setTheme(store.get("theme", systemDark.matches ? "dark" : "light"));
systemDark.addEventListener("change", (e) => {
  if (store.get("theme", null)) return;
  setTheme(e.matches ? "dark" : "light");
  render();
});
$$("[data-act]").forEach((b) => {
  if (b.dataset.act === "listen" && !canSpeak) return b.remove();
  b.append(icon(b.dataset.act));
  b.addEventListener("click", actions[b.dataset.act]);
});
$("#tabs").append(
  ...Object.entries(TABS).map(([id, name]) =>
    el(
      "button",
      {
        "data-view": id,
        onclick() {
          // دوسة تانية على الأخبار بتطلع لأولها وتجيب الجديد
          if (route().view !== id) return location.replace(`#${id}`);
          const page = $(`#${id}`);
          if (id === "news" && page.scrollTop < 40) load();
          page.scrollTo({ top: 0, behavior: "smooth" });
        },
      },
      icon(id),
      el("span", {}, name),
    ),
  ),
);
$("#map .find").append(icon("search"), "دوّر على بلد أو خبر");
$("#search form").addEventListener("submit", (e) => {
  e.preventDefault();
  $("#q").blur();
});
$("#q").addEventListener("input", (e) => {
  state.query = e.target.value;
  renderSearch();
});
$("#player").append(
  el("button", { class: "round speed", dir: "ltr", "aria-label": "الصوت والسرعة", onclick: () => voiceSheet() }),
  el("button", { class: "round", "data-play": "next", "aria-label": "الخبر اللي بعده", onclick: () => speak(speech.queue, speech.index + 1) }, icon("next")),
  el("button", { class: "round", "aria-label": "وقّف القراءة", onclick: () => ((speech.error = ""), stopSpeaking()) }, icon("stop")),
);
$("#map .zoom").append(
  el("button", { "data-zoom": "in", "aria-label": "قرّب", onclick: () => map.zoomBy(1.7) }, icon("plus")),
  el("button", { "data-zoom": "out", "aria-label": "بعّد", onclick: () => map.zoomBy(1 / 1.7) }, icon("minus")),
);
$("#map").dataset.drawer = "half";
map.onZoom(1, 2);
$("#map .grip").addEventListener("click", () => setDrawer(drawer() === "half" ? "tall" : "half"));
for (const part of [$("#map .grip"), $("#map .here")]) onSwipe(part, (way) => (way === "up" ? moveDrawer(1) : way === "down" && moveDrawer(-1)));
$("#sheet .veil").addEventListener("click", closeSheet);
on("translation", () => {
  if (["more", "story"].includes(route().view)) render();
  translate();
});
// زرار الرجوع بتاع الموبايل: بيقفل اللي مفتوح فوق الصفحة الأول
window.appBack = () => {
  if (!$("#sheet").hidden) return closeSheet(), true;
  if (route().view === "map" && drawer() === "tall") return setDrawer("half"), true;
  if (route().view === "map" && (state.land || state.spot)) return map.onCountry(null), true;
  return false;
};
addEventListener("hashchange", () => {
  closeSheet();
  if (route().view !== "story" && speech.queue[0]?.i === undefined && speech.queue.some((x) => x.i !== undefined)) stopSpeaking();
  if (route().view === "search") setTimeout(() => $("#q").focus(), 80);
  render();
});
addEventListener("resize", () => {
  hero.shown = far.shown = "";
  render();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  render();
  checkUpdate();
  if (Date.now() - state.at > (saving() ? 30 : 10) * 60e3) load();
  else translate();
});
$("#update-go").addEventListener("click", () => app.downloadUpdate());
checkUpdate();

if (state.welcomed && hasChoices()) state.cat = "mine";

state.feeds = await (await fetch("feeds.json")).json();
schedule();
startTranslation();
load();
