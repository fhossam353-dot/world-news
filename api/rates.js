import { readFileSync } from "node:fs";

const links = JSON.parse(readFileSync(new URL("../public/rates.json", import.meta.url), "utf8"));

// الأسعار لنسخة الويب (?id=usd أو ?id=gold)
export default async function handler(req, res) {
  const id = new URL(req.url, "http://localhost").searchParams.get("id");
  if (!Object.hasOwn(links, id ?? "")) {
    res.statusCode = 404;
    return res.end();
  }
  try {
    const reply = await fetch(links[id], { signal: AbortSignal.timeout(9000) });
    if (!reply.ok) throw new Error(`HTTP ${reply.status}`);
    const body = await reply.text();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=1800");
    res.end(body);
  } catch (err) {
    console.error(id, err.message);
    res.statusCode = 502;
    res.end();
  }
}
