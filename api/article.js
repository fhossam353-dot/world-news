import { readFileSync } from "node:fs";

const feeds = JSON.parse(readFileSync(new URL("../public/feeds.json", import.meta.url), "utf8"));

// الدومين الأساسي: www.bbc.co.uk > bbc.co.uk
const root = (host) => host.split(".").slice(/\.(?:co|com|net|org|gov)\.\w{2}$/.test(host) ? -3 : -2).join(".");
const known = new Set(feeds.flatMap((f) => [new URL(f.url).hostname, f.site.split("/")[0]]).map(root));
export const allowed = (link) => {
  try {
    const url = new URL(link);
    return url.protocol === "https:" && !url.port && known.has(root(url.hostname));
  } catch {
    return false;
  }
};

// نسخة الويب بس: صفحة المقال من موقع من مواقع المصادر (?url=). على الموبايل التطبيق بيجيبها بنفسه
export default async function handler(req, res) {
  let link = new URL(req.url, "http://localhost").searchParams.get("url")?.replace(/^http:/, "https:");
  try {
    let reply;
    for (let hops = 0; hops < 4; hops++) {
      if (!allowed(link)) {
        res.statusCode = 404;
        return res.end();
      }
      reply = await fetch(link, { headers: { "User-Agent": "Mozilla/5.0 WorldNews/1.0" }, redirect: "manual", signal: AbortSignal.timeout(15000) });
      const next = reply.headers.get("location");
      if (!next || reply.status < 300 || reply.status > 399) break;
      link = new URL(next, link).href;
    }
    if (!reply.ok) throw new Error(`HTTP ${reply.status}`);
    res.setHeader("Content-Type", "text/plain");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(Buffer.from(await reply.arrayBuffer()));
  } catch (err) {
    console.error(link, err.message);
    res.statusCode = 502;
    res.end();
  }
}
