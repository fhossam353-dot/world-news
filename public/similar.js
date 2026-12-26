import { norm } from "./news.js";

const STOP = new Set(
  "التي الذي الذين هذا هذه ذلك تلك بعد قبل خلال علي الي عن من في مع بين حول ضد منذ حتي كما لكن او ان انه انها كان كانت قال قالت يقول تقول بسبب اليوم امس غدا عاجل فيديو صور شاهد the and for with from that this after before over into amid says said has have will its are was were new what how why who his her their about more than live updates breaking".split(" ").map(norm),
);

// كلمات العنوان المهمة، من غير ال والواو وحروف الجر الملزوقة
export function tokens(title) {
  const out = new Set();
  for (let word of norm(title).split(/[^\p{L}\p{N}]+/u)) {
    if (STOP.has(word)) continue;
    word = word.replace(/^(?:[وف]?(?:[بك]?ال|لل))(?=.{3,})/, "").replace(/(?<=.{3,})(?:ات|ين|ون|يه|ه|ي|s)$/, "");
    if (word.length > 2) out.add(word);
  }
  return out;
}

const cache = new Map();
export function wordsOf(title) {
  if (!cache.has(title)) {
    if (cache.size > 6000) cache.clear();
    cache.set(title, tokens(title));
  }
  return cache.get(title);
}

export function alike(a, b) {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared >= 3 && shared / Math.min(a.size, b.size) >= 0.5;
}

// نفس الخبر عند مصادر تانية، خبر واحد من كل مصدر. arabic بترجع العنوان بالعربي لو متاح
export function related(story, items, arabic = (n) => (n.lang === "ar" ? n.title : null)) {
  const found = new Map();
  for (const other of items) {
    if (other.source === story.source || found.has(other.source)) continue;
    if (story.date && other.date && Math.abs(story.date - other.date) > 36 * 36e5) continue;
    const [a, b] = story.lang === other.lang ? [story.title, other.title] : [arabic(story), arabic(other)];
    if (a && b && alike(wordsOf(a), wordsOf(b))) found.set(other.source, other);
  }
  return [...found.values()];
}
