// بيجيب المقال من موقعه ويطلع منه الكلام والصور بس، عشان يتعرض بتصميم التطبيق.
// اللي بيرجع من هنا نص عادي وروابط صور https، فمفيش أي كود من الموقع بيدخل صفحتنا.
const LEAST = 280; // أقل من كده يبقى ملخص مش مقال
const MOST = 160;
const JUNK = new RegExp(
  "^(?:" +
    [
      "و?للمزيد", "ا?قر[أا](?:وا)? (?:أيض|ايض|المزيد)", "إقرأ (?:أيض|المزيد)", "شاهد (?:أيض|ايض)", "طالع أيض", "تابع(?:وا|ونا|نا)\\s", "تابع .*على (?:فيس|تويتر|واتس|تليجرام|جوجل|يوتيوب|إنستا)",
      "اشترك (?:الآن|في (?:قنا|نشر|خدمة|النشرة))", "انضم إلى قنا", "حمّ?ل تطبيق", "إعلان$", "نُ?شر (?:في|يوم|بتاريخ)", "تاريخ النشر", "آخر تحديث", "\\d+ ?/ ?\\d+$",
      "read more", "also read", "related(?: articles?| stories)?:?$", "more on this", "sign up", "subscribe", "advertisement", "share this", "follow us", "click here", "download the app", "watch:", "copyright ©", "(?:first )?published", "(?:last )?updated",
    ].join("|") +
    ")",
  "i",
);
const HEAD = /^H[1-6]$/;
const BLOCK = /^(?:P|DIV|SECTION|ARTICLE|MAIN|ASIDE|HEADER|FOOTER|UL|OL|DL|DT|DD|TABLE|TBODY|THEAD|TR|TD|TH|PRE|ADDRESS|HR|FIGURE|FIGCAPTION|DETAILS|SUMMARY|CENTER)$/;
const SKIP = /^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE|IFRAME|OBJECT|EMBED|VIDEO|AUDIO|FORM|BUTTON|INPUT|SELECT|TEXTAREA|SVG|CANVAS|NAV)$/i;

const tidy = (text) => text.replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim();
const same = (a, b) => a.replace(/[^\p{L}\p{N}]/gu, "") === b.replace(/[^\p{L}\p{N}]/gu, "");
export const wordsIn = (text) => text.split(/\s+/).filter(Boolean).length;

export class ReadError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

/* قراءة الصفحة */
export function decodePage(buffer) {
  const head = new TextDecoder("latin1").decode(buffer.slice(0, 4096));
  const name = head.match(/<meta[^>]+charset=["']?\s*([\w-]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(name).decode(buffer);
  } catch {
    return new TextDecoder().decode(buffer);
  }
}

// بيانات المقال اللي الموقع كاتبها للبحث: لو قايل إنه باشتراك بنحترم ده، ولو كاتب النص كامل بنستخدمه احتياطي
function* linked(value) {
  if (Array.isArray(value)) for (const x of value) yield* linked(x);
  else if (value && typeof value === "object") {
    yield value;
    if (value["@graph"]) yield* linked(value["@graph"]);
  }
}

function pageData(doc) {
  const found = { paid: false, body: "" };
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try {
      data = JSON.parse(script.textContent);
    } catch {
      continue;
    }
    for (const x of linked(data)) {
      if (!/Article|Posting|Report/i.test(String(x["@type"]))) continue;
      if (/^false$/i.test(String(x.isAccessibleForFree))) found.paid = true;
      if (typeof x.articleBody === "string" && x.articleBody.length > found.body.length) found.body = x.articleBody;
    }
  }
  if (/^(?:locked|metered)$/i.test(doc.querySelector('meta[property="article:content_tier"]')?.content ?? "")) found.paid = true;
  return found;
}

function photoUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" && !/\.svg(?:$|\?)|placeholder|\/(?:logo|avatar|icon|sprite|pixel|blank)s?[-_./]/i.test(url.href) ? url.href : null;
  } catch {
    return null;
  }
}

function photoOf(img, base) {
  const small = (name) => Number(img.getAttribute(name)) > 0 && Number(img.getAttribute(name)) < 160;
  if (small("width") || small("height")) return null;
  const sets = [img.getAttribute("srcset"), ...[...(img.closest("picture")?.querySelectorAll("source") ?? [])].map((s) => s.getAttribute("srcset"))].filter(Boolean);
  const sized = sets.flatMap((set) => set.split(/,\s+/).map((part) => part.trim().split(/\s+/))).map(([url, size]) => ({ url, size: parseFloat(size) || 0 }));
  // عرض مناسب للموبايل، مش أكبر نسخة
  const best = sized.filter((x) => x.size >= 500 && x.size <= 1300).sort((a, b) => a.size - b.size)[0];
  return photoUrl(best?.url ?? img.getAttribute("src") ?? "", base);
}

/* تحويل الصفحة لفقرات */
export function blocksOf(root, base) {
  const out = [];
  let [text, links] = ["", 0];
  const flush = (kind) => {
    const clean = tidy(text);
    // سطر كله روابط يبقى "أخبار ليها علاقة" مش من المقال
    if (clean && !(links > clean.length * 0.7 && clean.length < 260)) out.push({ kind, text: clean });
    [text, links] = ["", 0];
  };
  const walk = (node, kind, inLink) => {
    if (node.nodeType === 3) {
      text += node.data;
      if (inLink) links += tidy(node.data).length;
      return;
    }
    if (node.nodeType !== 1 || SKIP.test(node.tagName)) return;
    const tag = node.tagName.toUpperCase();
    const inside = (next) => node.childNodes.forEach((child) => walk(child, next, inLink || tag === "A"));
    if (tag === "BR") {
      if (/\n\s*$/.test(text)) flush(kind);
      else text += "\n";
    } else if (tag === "IMG") {
      const src = photoOf(node, base);
      if (src) {
        flush(kind);
        out.push({ kind: "photo", src, text: "" });
      }
    } else if (tag === "FIGURE") {
      flush(kind);
      const from = out.length;
      const caption = node.querySelector("figcaption");
      node.querySelectorAll("img").forEach((img) => walk(img, kind, false));
      if (out.length > from && caption) out[out.length - 1].text = tidy(caption.textContent).slice(0, 300);
      else if (out.length === from) inside(kind);
      flush(kind);
    } else if (HEAD.test(tag) || tag === "LI" || tag === "BLOCKQUOTE" || BLOCK.test(tag)) {
      flush(kind);
      const next = HEAD.test(tag) ? "head" : tag === "LI" ? "item" : tag === "BLOCKQUOTE" ? "quote" : kind;
      inside(next);
      flush(next);
    } else inside(kind);
  };
  walk(root, "text", false);
  flush("text");
  return out;
}

export function polish(blocks, { title = "", photo = null } = {}) {
  const seen = new Set();
  const list = blocks.filter((b) => {
    const key = b.kind === "photo" ? b.src.split("?")[0] : b.text;
    if (seen.has(key)) return false;
    seen.add(key);
    if (b.kind === "photo") return true;
    if (!/[\p{L}\p{N}]/u.test(b.text) || same(b.text, title)) return false;
    return !(b.text.length < 200 && JUNK.test(b.text));
  });
  // عنوان فرعي مفيش تحته كلام
  const kept = list.filter((b, i) => b.kind !== "head" || (list[i + 1] && list[i + 1].kind !== "head"));
  const first = kept.findIndex((b) => b.kind === "photo");
  const early = first >= 0 && first < 3 ? kept.splice(first, 1)[0] : null;
  const lead = early ?? (photo ? { kind: "photo", src: photo, text: "" } : null);
  let photos = 0;
  return { lead, blocks: kept.filter((b) => b.kind !== "photo" || ++photos <= 8).slice(0, MOST) };
}

const lengthOf = (blocks) => blocks.reduce((sum, b) => sum + (b.kind === "photo" ? 0 : b.text.length), 0);

export function extract(doc, url, title, Reader) {
  const { paid, body } = pageData(doc);
  if (paid) throw new ReadError("paid");
  doc.head.prepend(Object.assign(doc.createElement("base"), { href: url }));
  const photo = photoUrl(doc.querySelector('meta[property="og:image"], meta[name="og:image"], meta[name="twitter:image"]')?.getAttribute("content") ?? "", url);
  const found = new Reader(doc, { charThreshold: LEAST, serializer: (node) => node }).parse();
  let result = polish(found ? blocksOf(found.content, url) : [], { title, photo });
  if (lengthOf(result.blocks) < LEAST && body.length > LEAST) {
    result = polish(body.split(/\n+|(?<=[.!؟?])\s{2,}/).map((text) => ({ kind: "text", text: tidy(text.replace(/<[^>]*>/g, " ")) })).filter((b) => b.text), { title, photo });
  }
  if (lengthOf(result.blocks) < LEAST) throw new ReadError("short");
  return { ...result, words: result.blocks.reduce((sum, b) => sum + (b.kind === "photo" ? 0 : wordsIn(b.text)), 0) };
}

let tool;
const loadTool = () =>
  (tool ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src: "vendor/readability.js" });
    script.onload = () => resolve(window.Readability);
    script.onerror = () => {
      tool = undefined;
      reject(new ReadError("failed"));
    };
    document.head.append(script);
  }));

export async function readArticle({ url, title }) {
  const Reader = await loadTool();
  let page;
  try {
    const res = await fetch(`api/article?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout?.(25000) });
    if (!res.ok) throw new Error(res.status);
    page = decodePage(await res.arrayBuffer());
  } catch {
    throw new ReadError(navigator.onLine === false ? "offline" : "closed");
  }
  return extract(new DOMParser().parseFromString(page, "text/html"), url, title, Reader);
}
