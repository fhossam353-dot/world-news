import { PLACES, ARAB, EUROPE } from "./places.js";

export const CATEGORIES = {
  mine: { name: "ليك", heading: "أخبار من اختياراتك", tone: "#0a5c70", bright: "#7fd8ea" },
  all: { name: "الكل", heading: "آخر التحديثات", tone: "#0c1a2b", bright: "#c9d7e6" },
  war: { name: "حروب", heading: "آخر أخبار الحروب", tone: "#b5301a", bright: "#ff7557" },
  economy: { name: "اقتصاد", heading: "آخر أخبار الاقتصاد", tone: "#0b57bd", bright: "#63a8ff" },
  sport: { name: "رياضة", heading: "آخر أخبار الرياضة", tone: "#3a6212", bright: "#b9e34f" },
  egypt: { name: "مصر", heading: "آخر أخبار مصر", tone: "#855300", bright: "#ffc043" },
  arab: { name: "دول عربية", heading: "آخر أخبار الدول العربية", tone: "#8a2b5c", bright: "#ff9acb" },
  europe: { name: "دول أوروبا", heading: "آخر أخبار أوروبا", tone: "#4b3fb0", bright: "#b3a8ff" },
  us: { name: "أمريكا", heading: "آخر أخبار أمريكا", tone: "#0b6b5c", bright: "#4fd1b5" },
  world: { name: "باقي العالم", heading: "آخر أخبار باقي العالم", tone: "#33475e", bright: "#c9d7e6" },
};

const WAR = "حرب|حروب|قصف|غاره|غارات|هجوم|هجمات|جيش|قتلي|شهداء|هدنه|وقف اطلاق النار|وقف لاطلاق النار|صاروخ|صواريخ|مسيرات|عسكري|عسكريه|معارك|اشتباكات|احتلال|نزوح|war|wars|airstrike|airstrikes|air strikes|missile|missiles|troops|ceasefire|cease-fire|truce|military|army|drone|drones|invasion|bombing|shelling|militants|hostages";
const ECONOMY = "اقتصاد|اقتصادي|اقتصاديه|اسعار|سعر|الذهب|نفط|دولار|بنك|بنوك|تضخم|اسواق|بورصه|استثمار|استثمارات|الفائده|اسهم|صادرات|واردات|الجنيه|economy|economic|market|markets|stocks|oil|inflation|interest rate|interest rates|federal reserve|tariff|tariffs|gold|bank|banks|earnings|investors|bitcoin|gdp";
// كلام بيبقى في الرياضة وفي غيرها: بيمنع "هجوم الفريق" تتحسب حرب بس
const MAYBE_SPORT = "الدوري|كاس|هداف|مدرب|match|league|coach";
// كلام رياضة أكيد. "الأهلي" لوحدها ممكن تبقى البنك أو المستشفى، و"الدوري" ممكن تبقى الاجتماع الدوري
const SPORT = "مباراه|مباريات|كره القدم|اتحاد الكره|الدوري الممتاز|الدوري المصري|الدوري الانجليزي|الدوري الاسباني|الدوري الايطالي|الدوري الالماني|الدوري الفرنسي|الدوري السعودي|دوري ابطال|دوري المحترفين|دوري نايل|كاس العالم|كاس الامم|كاس مصر|كاس السوبر|السوبر المصري|مونديال|منتخب مصر|منتخب الفراعنه|مدرب منتخب|المنتخب الوطني|لاعب|لاعبين|لاعبي|حارس مرمي|بيراميدز|النادي الاهلي|مدرب الاهلي|نجم الاهلي|جماهير الاهلي|الاهلي والزمالك|الزمالك|ريال مدريد|مانشستر سيتي|مانشستر يونايتد|ليفربول|محمد صلاح|اولمبياد|فورمولا 1|nfl|nba|mlb|nhl|playoffs|touchdown|quarterback|super bowl|premier league|champions league|europa league|la liga|serie a|world cup|fifa|uefa|midfielder|goalkeeper|olympics|grand slam|wimbledon";
const LEADERS = "ترامب|ترمب|روبيو|trump|vance|rubio";

export const norm = (s) =>
  s.toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");

// بيطابق الكلمة كاملة مع حروف زي و، ف، ب، ك، ل، ال (القاهرة، للقاهرة، بالقاهرة)
const words = (list, flags = "u") => {
  const any = list.replace(/\./g, "\\.").replace(/(^|\|)ال/g, "$1(?:ال|لل)");
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:[وف])?(?:[بكل])?(?:ال|ل)?(${any})(?![\\p{L}\\p{N}])`, flags);
};

const war = words(WAR);
const economy = words(ECONOMY);
const sport = words(SPORT);
const maybeSport = words(MAYBE_SPORT);
const district = /(حي|منطقه|شارع|كوبري|بنك) (الزمالك|ليفربول)/;
const leaders = words(LEADERS);
const prayer = words("صلاه|اذان|مواقيت");

// كل أسماء الأماكن في بحث واحد بدل بحث لكل دولة، والاسم الأطول قبل الأقصر (غينيا بيساو قبل غينيا)
const placeOf = new Map(
  PLACES.flatMap(([name, lon, lat, country, list]) => list.split("|").map((word) => [word, { name, lon, lat, country }])),
);
const anyPlace = words([...placeOf.keys()].sort((a, b) => b.length - a.length).join("|"), "gu");
const washington = placeOf.get("واشنطن");

function firstPlace(text) {
  for (const [, word] of text.matchAll(anyPlace)) {
    const place = placeOf.get(word) ?? placeOf.get(word.replace(/^لل/, "ال"));
    if (place.country !== "ma" || !prayer.test(text)) return place;
  }
  return null;
}

// قسم البلد من مكان الخبر، ولو مش معروف يبقى من بلد المصدر
function regionOf(country, feedRegion) {
  if (!country) return feedRegion;
  if (country === "egypt" || country === "us") return country;
  if (ARAB.includes(country)) return "arab";
  return EUROPE.includes(country) ? "europe" : "world";
}

export function classify(item) {
  const title = norm(item.title);
  const text = `${title} ${norm(item.summary)}`;
  const place = firstPlace(title) ?? (leaders.test(title) ? washington : firstPlace(text));
  const cats = [];
  const isSport = item.region === "sport" || (sport.test(title) && !district.test(title));
  if (!isSport && !sport.test(text) && !maybeSport.test(text)) {
    if (war.test(title)) cats.push("war");
    if (economy.test(title) || item.source === "cnbc") cats.push("economy");
  }
  cats.push(isSport ? "sport" : regionOf(place?.country, item.region));
  return {
    ...item,
    cats,
    cat: cats[0],
    place: place && { name: place.name, lon: place.lon, lat: place.lat },
  };
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };

const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });

function field(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  const raw = decode(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
  return decode(raw.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

const shorten = (s, max) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(" ", max))}…`);

export function parseFeed(xml, feed, now = Date.now()) {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [])
    .map((item) => {
      const title = field(item, "title");
      const summary = field(item, "description").replace(/The post .* appeared first on .*$/, "").trim();
      const date = Date.parse(field(item, "pubDate") || field(item, "dc:date")) || 0;
      return {
        title,
        summary: summary === title ? "" : shorten(summary, 420),
        url: field(item, "link"),
        date: Math.min(date, now),
        source: feed.id,
        sourceName: feed.name,
        region: feed.region,
        lang: feed.lang,
      };
    })
    .filter((n) => n.title && /^https?:\/\//i.test(n.url))
    .filter((n) => !n.date || now - n.date < 4 * 864e5)
    .slice(0, 20)
    .map(classify);
}

export function merge(lists) {
  const seen = new Set();
  return lists
    .flat()
    .sort((a, b) => b.date - a.date)
    .filter((n) => {
      const title = `${n.source}|${n.title}`;
      return !seen.has(n.url) && !seen.has(title) && seen.add(n.url) && seen.add(title);
    });
}

export function select(items, cat = "all", query = "") {
  const q = norm(query.trim());
  return items.filter((n) => (cat === "all" || n.cats.includes(cat)) && (!q || norm(`${n.title} ${n.summary} ${n.sourceName}`).includes(q)));
}

export function decodeBytes(buffer) {
  const head = new TextDecoder("latin1").decode(buffer.slice(0, 200));
  const encoding = head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(encoding).decode(buffer);
  } catch {
    return new TextDecoder().decode(buffer);
  }
}
