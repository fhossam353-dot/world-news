import { norm } from "./news.js";

const SPOKEN = { دهب: "ذهب", كوره: "كره القدم" };
const DAYS = 30;
const LIMIT = 60;

// "السودان" بتلاقي السودان وللسودان والسودانية، و"مصر" مبتلاقيش مصرع
export function topicTest(topic) {
  const parts = norm(topic.trim())
    .split(/[^\p{L}\p{N}]+/u)
    .map((word) => word.replace(/^ال(?=.{2})/, ""))
    .filter(Boolean)
    .map((word) => SPOKEN[word] ?? word)
    .map((word) => new RegExp(`(?<![\\p{L}\\p{N}])(?:[وف])?(?:[بكل])?(?:ال|ل)?${word}${word.length > 3 ? "" : "(?:ي|يه|يين)?(?![\\p{L}\\p{N}])"}`, "u"));
  if (!parts.length) return () => false;
  return (n, arabic = "") => {
    const text = norm(`${n.title} ${n.summary} ${arabic} ${n.place?.name ?? ""}`);
    return parts.every((part) => part.test(text));
  };
}

// بتزود الجديد على أخبار كل موضوع، عشان الموضوع يفضل فيه أخبار أقدم من اللي المواقع بتبعتها
export function collect(topics, items, kept, arabic = () => "", now = Date.now()) {
  return Object.fromEntries(
    topics.map((topic) => {
      const test = topicTest(topic);
      const stories = new Map();
      for (const n of [...items.filter((x) => test(x, arabic(x))), ...(kept[topic] ?? [])]) {
        if (!stories.has(n.url) && (!n.date || now - n.date < DAYS * 864e5)) stories.set(n.url, n);
      }
      return [topic, [...stories.values()].sort((a, b) => b.date - a.date).slice(0, LIMIT)];
    }),
  );
}
