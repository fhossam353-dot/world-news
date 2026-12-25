import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import news from "./api/news.js";

const FILES = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
  "/manifest.json": ["manifest.json", "application/manifest+json"],
};

const port = process.env.PORT || 3000;

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname === "/api/news") return await news(req, res);
    if (!Object.hasOwn(FILES, pathname)) return res.writeHead(404).end("Not found");
    const [file, type] = FILES[pathname];
    res.setHeader("Content-Type", `${type}; charset=utf-8`);
    res.end(await readFile(new URL(`./public/${file}`, import.meta.url)));
  } catch (err) {
    console.error(err);
    res.writeHead(500).end("Server error");
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
