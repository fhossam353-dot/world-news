const list = document.querySelector("#list");
const status = document.querySelector("#status");
const input = document.querySelector("input");
const tabs = [...document.querySelectorAll("nav button")];
let category = "";
let latest = 0;

function el(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function load() {
  const id = ++latest;
  tabs.forEach((b) => b.setAttribute("aria-pressed", b.dataset.category === category));
  list.replaceChildren();
  status.textContent = "جاري التحميل...";
  try {
    const res = await fetch(`/api/news?${new URLSearchParams({ category, q: input.value })}`);
    if (!res.ok) throw new Error(res.status);
    const { items, failed } = await res.json();
    if (id !== latest) return;
    status.textContent = failed.length ? `تعذر تحميل: ${failed.join("، ")}` : items.length ? "" : "مفيش أخبار.";
    for (const n of items) {
      const article = document.createElement("article");
      const link = el("a", n.title);
      link.href = n.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const title = document.createElement("h2");
      title.append(link);
      const when = n.date ? new Date(n.date).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "";
      article.append(title, el("p", n.summary), el("small", [n.source, when].filter(Boolean).join(" · ")));
      list.append(article);
    }
  } catch {
    if (id === latest) status.textContent = "حصلت مشكلة، جرّب تاني.";
  }
}

tabs.forEach((b) => b.addEventListener("click", () => { category = b.dataset.category; load(); }));
document.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); load(); });
load();
