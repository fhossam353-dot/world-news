import { readFileSync } from "node:fs";

const feeds = JSON.parse(readFileSync(new URL("../public/feeds.json", import.meta.url), "utf8"));

// بيرجع خلاصة RSS لمصدر من القايمة بس (?id=bbcar)
export default async function handler(req, res) {
  const id = new URL(req.url, "http://localhost").searchParams.get("id");
  const feed = feeds.find((f) => f.id === id);
  if (!feed) {
    res.statusCode = 404;
    return res.end();
  }
  try {
    const reply = await fetch(feed.url, {
      headers: { "User-Agent": "WorldNews/1.0 (RSS reader)" },
      signal: AbortSignal.timeout(9000),
    });
    if (!reply.ok) throw new Error(`HTTP ${reply.status}`);
    const body = Buffer.from(await reply.arrayBuffer());
    res.setHeader("Content-Type", "text/plain");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "s-maxage=300");
    res.end(body);
  } catch (err) {
    console.error(id, err.message);
    res.statusCode = 502;
    res.end();
  }
}
