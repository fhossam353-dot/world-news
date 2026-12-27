// بيعمل صورة قمر صناعي صغيرة لكل دولة (public/places/<كود>.webp) من خريطة التطبيق نفسها.
// محتاج playwright وPython Pillow: شغّل السيرفر (npm start) وبعدها:
//   node tools/stamps.mjs <مسار playwright> http://localhost:3000
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const [, , library, site] = process.argv;
const { chromium } = createRequire(import.meta.url)(library);
const SIDE = 256;
// دول شكلها العام في النص مش واضح: جزر بعيدة أو مساحة كبيرة جداً. [خط الطول، خط العرض، العرض بالدرجات]
const FIX = { ru: [96, 62, 66], us: [-97, 39, 47], cl: [-71, -36, 40], no: [15, 65, 15], nz: [172.5, -41, 13], pt: [-8.2, 39.6, 6], es: [-3.6, 40, 11], nl: [5.4, 52.2, 3.6], dk: [10.5, 56, 5], ec: [-78.5, -1.4, 7], fj: [178.6, -17.8, 5], ki: [173, 1.4, 6], jp: [137.5, 37.5, 19], id: [117.5, -2.5, 44], my: [109.5, 4, 19], gq: [10.3, 1.6, 2.4], za: [24.7, -29, 16], tf: [69.5, -49.3, 4], aq: [0, -82, 60] };

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ bypassCSP: true, deviceScaleFactor: 1 });
await page.route("**/stamps.html", (r) => r.fulfill({ contentType: "text/html", body: `<style>canvas{width:${SIDE}px;height:${SIDE}px}</style><body>` }));
await page.goto(`${site}/stamps.html`);
const codes = await page.evaluate(async (SIDE) => {
  const { Globe } = await import("/globe.js");
  const { loadMap } = await import("/map.js");
  const canvas = document.body.appendChild(document.createElement("canvas"));
  window.globe = new Globe(canvas, { still: true, frame: (w, h) => ({ cx: w / 2, cy: h / 2, r: 60 }) });
  const { countries } = await loadMap();
  await new Promise((done) => setTimeout(done, 3000));
  window.list = [...new Map(countries.filter((c) => c.code && c.name).reverse().map((c) => [c.code, c])).values()];
  return window.list.map((c) => c.code);
}, SIDE);
mkdirSync("public/places", { recursive: true });
for (const code of codes) {
  const data = await page.evaluate(([code, SIDE, fix]) => {
    const c = window.list.find((x) => x.code === code);
    const [lon, lat, size] = fix ?? [c.lon, c.lat, c.size];
    globe.view = { lon, lat: Math.max(-82, Math.min(82, lat)) };
    // عتبة الدقة في globe.lines هي الزوم، فالرقم هنا للدقة بس والحجم الحقيقي في r
    globe.zoom = 6;
    globe.size.r = Math.min(9000, (SIDE * 0.8) / (Math.max(0.6, size) * (Math.PI / 180))) / 6;
    globe.land = code;
    globe.paint();
    return document.querySelector("body > canvas:last-child").toDataURL("image/png");
  }, [code, SIDE, FIX[code]]);
  writeFileSync(`/tmp/stamp-${code}.png`, Buffer.from(data.split(",")[1], "base64"));
}
await browser.close();
execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image
for code in sys.argv[1:]: Image.open(f"/tmp/stamp-{code}.png").convert("RGB").save(f"public/places/{code}.webp", quality=74, method=6)
`, ...codes]);
console.log(codes.length, "pictures");
