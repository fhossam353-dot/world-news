import { LAND } from "./land.js";
import { CATEGORIES } from "./news.js";

const RAD = Math.PI / 180;
const DOTS = LAND.split(",").flatMap((hex, row) => {
  const lat = (85 - row * 2.5) * RAD;
  const n = Math.max(1, Math.round((360 * Math.cos(lat)) / 2.5));
  const bits = [...hex].map((h) => parseInt(h, 16).toString(2).padStart(4, "0")).join("");
  return Array.from({ length: n }, (_, i) => i)
    .filter((i) => bits[i] === "1")
    .map((i) => [(-180 + ((i + 0.5) * 360) / n) * RAD, Math.sin(lat), Math.cos(lat)]);
});

export class Globe {
  constructor(canvas, onPick) {
    this.canvas = canvas;
    this.onPick = onPick;
    this.view = { lon: -40, lat: 22 };
    this.spots = [];
    this.selected = null;
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.fonts?.ready.then(() => this.draw());
    canvas.addEventListener("pointerdown", (e) => {
      cancelAnimationFrame(this.frame);
      canvas.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, view: this.view, moved: false };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (Math.hypot(dx, dy) > 6) this.drag.moved = true;
      if (!this.drag.moved) return;
      const { lon, lat } = this.drag.view;
      this.view = { lon: lon - dx * 0.4, lat: Math.max(-70, Math.min(70, lat + dy * 0.4)) };
      this.draw();
    });
    canvas.addEventListener("pointerup", (e) => {
      if (this.drag && !this.drag.moved) this.tap(e);
      this.drag = null;
    });
    canvas.addEventListener("pointercancel", () => (this.drag = null));
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = w * ratio;
    this.canvas.height = h * ratio;
    this.ratio = ratio;
    this.size = { cx: w / 2, cy: h * 0.56, r: Math.min(w * 0.44, h * 0.42) };
    this.draw();
  }

  setSpots(spots) {
    this.spots = spots;
    this.draw();
  }

  focus(name) {
    this.selected = name;
    const spot = this.spots.find((s) => s.name === name);
    if (spot) this.fly({ lon: spot.lon, lat: Math.max(-60, Math.min(60, spot.lat - 8)) });
    else this.draw();
  }

  fly(to) {
    cancelAnimationFrame(this.frame);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.view = to;
      return this.draw();
    }
    const from = this.view;
    const turn = ((((to.lon - from.lon + 540) % 360) + 360) % 360) - 180;
    let start;
    const step = (t) => {
      start ??= t;
      const k = Math.min(1, (t - start) / 1000);
      const ease = 1 - (1 - k) ** 3;
      this.view = { lon: from.lon + turn * ease, lat: from.lat + (to.lat - from.lat) * ease };
      this.draw();
      if (k < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  project(lon, sinLat, cosLat) {
    const d = lon - this.view.lon * RAD;
    const s = Math.sin(this.view.lat * RAD);
    const c = Math.cos(this.view.lat * RAD);
    const { cx, cy, r } = this.size;
    return {
      x: cx + cosLat * Math.sin(d) * r,
      y: cy - (c * sinLat - s * cosLat * Math.cos(d)) * r,
      z: s * sinLat + c * cosLat * Math.cos(d),
    };
  }

  at(spot) {
    return this.project(spot.lon * RAD, Math.sin(spot.lat * RAD), Math.cos(spot.lat * RAD));
  }

  tap(e) {
    const box = this.canvas.getBoundingClientRect();
    const near = this.spots
      .map((spot) => ({ spot, p: this.at(spot) }))
      .filter(({ p }) => p.z > 0.05)
      .map(({ spot, p }) => ({ spot, d: Math.hypot(p.x - (e.clientX - box.left), p.y - (e.clientY - box.top)) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 26) this.onPick(near.spot.name);
  }

  draw() {
    if (!this.size) return;
    const g = this.canvas.getContext("2d");
    const { cx, cy, r } = this.size;
    const disc = (x, y, radius) => {
      g.beginPath();
      g.arc(x, y, radius, 0, 7);
      g.fill();
    };
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const glow = g.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.14);
    glow.addColorStop(0, "rgba(99,168,255,0.38)");
    glow.addColorStop(1, "rgba(99,168,255,0)");
    g.fillStyle = glow;
    disc(cx, cy, r * 1.14);
    const sea = g.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.1, cx, cy, r);
    sea.addColorStop(0, "#17395f");
    sea.addColorStop(1, "#081626");
    g.fillStyle = sea;
    disc(cx, cy, r);
    g.fillStyle = "#b9d6f5";
    for (const [lon, sinLat, cosLat] of DOTS) {
      const p = this.project(lon, sinLat, cosLat);
      if (p.z <= 0.03) continue;
      g.globalAlpha = 0.25 + 0.75 * p.z;
      disc(p.x, p.y, (r / 172) * (0.9 + 1.5 * p.z));
    }
    g.globalAlpha = 1;
    const active = this.spots.find((s) => s.name === this.selected);
    for (const spot of [...this.spots.filter((s) => s !== active).reverse(), active].filter(Boolean)) {
      const { x, y, z } = this.at(spot);
      if (z <= 0.05) continue;
      g.fillStyle = CATEGORIES[spot.cat].bright;
      if (spot === active) {
        g.globalAlpha = 0.22;
        disc(x, y, 26);
        g.globalAlpha = 0.4;
        disc(x, y, 16);
        g.globalAlpha = 1;
      }
      disc(x, y, spot === active ? 8 : Math.min(8, 4 + spot.count * 0.6));
      g.lineWidth = 2;
      g.strokeStyle = "#050c16";
      g.stroke();
      if (spot === active) this.label(g, x, y, spot.count > 1 ? `${spot.name} (${spot.count})` : spot.name);
    }
  }

  label(g, x, y, text) {
    g.font = "600 15px Alexandria, Tahoma, sans-serif";
    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const w = g.measureText(text).width + 28;
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect ? g.roundRect(x - w / 2, y - 68, w, 34, 17) : g.rect(x - w / 2, y - 68, w, 34);
    g.fill();
    g.beginPath();
    g.moveTo(x - 6, y - 35);
    g.lineTo(x + 6, y - 35);
    g.lineTo(x, y - 27);
    g.fill();
    g.fillStyle = "#050c16";
    g.fillText(text, x, y - 50);
  }
}
