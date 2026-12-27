import { CATEGORIES } from "./news.js";
import { Globe } from "./globe.js";
import { loadMap } from "./map.js";

const W = 1080;
const H = 1350;
const EDGE = 72;

function wrap(g, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

const font = (weight, size) => `${weight} ${size}px Beiruti, Tahoma, sans-serif`;

// الخبر على صورة 1080×1350 بنفس شكل التطبيق: العنوان في السما، ومكان الخبر تحته منور. بترجع data URL
export async function shareCard({ title, source, cat, place, name }) {
  const [map] = await Promise.all([loadMap().catch(() => null), document.fonts.ready]);
  const canvas = document.createElement("canvas");
  canvas.style.cssText = `position:fixed;left:-${W}px;top:0;width:${W / 2}px;height:${H / 2}px`;
  document.body.append(canvas);
  const rtl = /[\u0600-\u06ff]/.test(title);
  const g = canvas.getContext("2d");
  g.wordSpacing = "10px";
  let size = 96;
  let lines;
  do {
    size -= 4;
    g.font = font(800, size);
    lines = wrap(g, title, W - EDGE * 2);
  } while (size > 40 && lines.length * size * 1.18 > 460);
  const text = 190;
  const limb = Math.max(480, text + lines.length * size * 1.18 + 40);

  const globe = new Globe(canvas, { still: true, ratio: 2, horizon: { limb: limb / 2, aim: (limb + (H - limb) * 0.42) / 2 } });
  globe.map = map;
  globe.resize();
  globe.aim(place, false);
  globe.paint();

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = "#04080f";
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "source-over";
  const shade = g.createLinearGradient(0, H - 300, 0, H);
  shade.addColorStop(0, "rgba(4,8,15,0)");
  shade.addColorStop(0.6, "rgba(4,8,15,.9)");
  g.fillStyle = shade;
  g.fillRect(0, H - 300, W, 300);

  g.textBaseline = "middle";
  const write = (words, x, y, weight, px, color, side = "right") => {
    g.direction = "rtl";
    g.textAlign = side;
    g.font = font(weight, px);
    g.fillStyle = color;
    g.fillText(words, x, y);
  };
  write(name ?? CATEGORIES[cat].name, W - EDGE, 130, 700, 48, "#ffb92e");
  g.font = font(800, size);
  g.fillStyle = "#fff";
  g.direction = rtl ? "rtl" : "ltr";
  g.textAlign = rtl ? "right" : "left";
  lines.slice(0, 9).forEach((line, i) => g.fillText(line, rtl ? W - EDGE : EDGE, text + size * 0.62 + i * size * 1.18));
  write("أخبار العالم", W - EDGE, H - 74, 800, 50, "#fff");
  write(`المصدر: ${source}`, EDGE, H - 74, 600, 40, "#c3d0df", "left");
  canvas.remove();
  return canvas.toDataURL("image/jpeg", 0.9);
}
