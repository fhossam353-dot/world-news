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

const plain = (n) => (n.lang === "ar" ? n.title : null);

/** نفس نتيجة related بالظبط، بس بفهرس كلمات بدل مقارنة كل خبر بكل خبر. بترجع دالة بتاخد الخبر. */
export function relatedIn(items, arabic = plain) {
  const own = new Map(); // كلمة في العنوان الأصلي، بلغته
  const ours = new Map(); // كلمة في العنوان العربي
  const add = (map, key, i) => (map.has(key) ? map.get(key).push(i) : map.set(key, [i]));
  const titles = items.map((n, i) => {
    const mine = wordsOf(n.title);
    const title = arabic(n);
    const ar = title && title !== n.title ? wordsOf(title) : title ? mine : null;
    for (const word of mine) add(own, `${n.lang}:${word}`, i);
    if (ar) for (const word of ar) add(ours, word, i);
    return { mine, ar };
  });
  return (story) => {
    const hits = new Set();
    const look = (words, listOf, sizeOf, fits) => {
      const shared = new Map();
      for (const word of words) for (const i of listOf(word) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1);
      for (const [i, count] of shared) if (count >= 3 && fits(items[i]) && count / Math.min(words.size, sizeOf(titles[i])) >= 0.5) hits.add(i);
    };
    look(wordsOf(story.title), (word) => own.get(`${story.lang}:${word}`), (t) => t.mine.size, () => true);
    const title = arabic(story);
    if (title) look(wordsOf(title), (word) => ours.get(word), (t) => t.ar.size, (n) => n.lang !== story.lang);
    const found = new Map();
    for (const i of [...hits].sort((a, b) => a - b)) {
      const other = items[i];
      if (other.source === story.source || found.has(other.source)) continue;
      if (story.date && other.date && Math.abs(story.date - other.date) > 36 * 36e5) continue;
      found.set(other.source, other);
    }
    return [...found.values()];
  };
}
