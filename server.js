import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import feed from "./api/feed.js";
import rates from "./api/rates.js";
import article from "./api/article.js";

const TYPES = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".ttf": "font/ttf",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".bin": "application/octet-stream",
};
const port = process.env.PORT || 3000;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/api/feed") return feed(req, res);
  if (pathname === "/api/rates") return rates(req, res);
  if (pathname === "/api/article") return article(req, res);
  const file = pathname === "/" ? "/index.html" : pathname;
  const type = TYPES[extname(file)];
  if (!type || !/^(\/[\w-]+)+\.\w+$/.test(file)) return res.writeHead(404).end();
  try {
    const body = await readFile(new URL(`./public${file}`, import.meta.url));
    res.setHeader("Content-Type", `${type}; charset=utf-8`);
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
