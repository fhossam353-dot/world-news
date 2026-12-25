import { getNews } from "../lib/news.js";

export default async function handler(req, res) {
  const params = new URL(req.url, "http://localhost").searchParams;
  const data = await getNews({ category: params.get("category"), query: params.get("q") });
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", data.failed.length ? "no-store" : "s-maxage=300");
  res.end(JSON.stringify(data));
}
