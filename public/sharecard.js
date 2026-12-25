import { CATEGORIES } from "./news.js";
import { SCENES } from "./scenes.js";

const W = 1080;
const H = 1350;
const ART = 640;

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

async function picture(scene) {
  const svg = scene.art.replace("<svg", `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${ART}"`);
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
}

// بترسم الخبر على صورة 1080×1350 وترجعها data URL
export async function shareCard({ title, source, cat, rtl }) {
  const scene = SCENES[cat];
  await document.fonts.ready;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d");
  g.fillStyle = scene.ground;
  g.fillRect(0, 0, W, H);
  g.drawImage(await picture(scene), 0, 0, W, ART);
  g.textBaseline = "middle";
  g.direction = "rtl";
  g.textAlign = "right";

  g.font = "600 34px 'IBM Plex Sans Arabic', Tahoma, sans-serif";
  const tag = CATEGORIES[cat].name;
  const tagWidth = g.measureText(tag).width + 60;
  g.fillStyle = scene.accent;
  g.beginPath();
  if (g.roundRect) g.roundRect(W - 72 - tagWidth, ART + 36, tagWidth, 62, 31);
  else g.rect(W - 72 - tagWidth, ART + 36, tagWidth, 62);
  g.fill();
  g.fillStyle = "#14100c";
  g.fillText(tag, W - 72 - 30, ART + 68);

  let size = 78;
  let lines;
  do {
    g.font = `700 ${size}px Alexandria, Tahoma, sans-serif`;
    lines = wrap(g, title, W - 144);
    size -= 4;
  } while (size > 34 && lines.length * (size + 4) * 1.42 > 400);
  size += 4;
  g.fillStyle = "#fff";
  g.direction = rtl ? "rtl" : "ltr";
  g.textAlign = rtl ? "right" : "left";
  lines.slice(0, 9).forEach((line, i) => g.fillText(line, rtl ? W - 72 : 72, ART + 160 + size * 0.7 + i * size * 1.42));

  g.fillStyle = "rgba(255,255,255,.22)";
  g.fillRect(72, H - 128, W - 144, 2);
  g.direction = "rtl";
  g.fillStyle = "#fff";
  g.textAlign = "right";
  g.font = "700 36px Alexandria, Tahoma, sans-serif";
  g.fillText("أخبار العالم", W - 72, H - 68);
  g.textAlign = "left";
  g.font = "400 32px 'IBM Plex Sans Arabic', Tahoma, sans-serif";
  g.fillText(`المصدر: ${source}`, 72, H - 68);
  return canvas.toDataURL("image/jpeg", 0.9);
}
