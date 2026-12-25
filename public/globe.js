import { LAND, FINE } from "./land.js";
import { CATEGORIES } from "./news.js";
import { PLACES } from "./places.js";

const RAD = Math.PI / 180;
const dots = (land, step) =>
  land.split(",").flatMap((hex, row) => {
    const lat = (85 - row * step) * RAD;
    const n = Math.max(1, Math.round((360 * Math.cos(lat)) / step));
    const bits = [...hex].map((h) => parseInt(h, 16).toString(2).padStart(4, "0")).join("");
    return Array.from({ length: n }, (_, i) => i)
      .filter((i) => bits[i] === "1")
      .map((i) => [(-180 + ((i + 0.5) * 360) / n) * RAD, Math.sin(lat), Math.cos(lat)]);
  });
const COARSE = dots(LAND, 2.5);
const DENSE = dots(FINE, 1.25);
const NEAR = 1.7;

const MAX_ZOOM = 5;
const NAMES = PLACES.map(([name, lon, lat]) => ({ name, lon, lat }));
const clampLat = (lat) => Math.max(-75, Math.min(75, lat));

export class Globe {
  constructor(canvas, onPick) {
    this.canvas = canvas;
    this.onPick = onPick;
    this.view = { lon: -40, lat: 22 };
    this.spots = [];
    this.selected = null;
    this.zoom = 1;
    this.fingers = new Map();
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.fonts?.ready.then(() => this.draw());
    canvas.addEventListener("pointerdown", (e) => {
      cancelAnimationFrame(this.frame);
      canvas.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.grab(this.fingers.size > 1);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.fingers.has(e.pointerId) || !this.drag) return;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pull();
    });
    canvas.addEventListener("pointerup", (e) => {
      if (this.drag && !this.drag.moved) this.tap(e);
      this.release(e);
    });
    canvas.addEventListener("pointercancel", (e) => this.release(e));
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.setZoom(this.zoom * Math.exp(-e.deltaY / 400));
      },
      { passive: false },
    );
  }

  /* صباع بيلف الكرة، وصباعين بيقربوا ويلفوا في نفس الوقت */
  touch() {
    const all = [...this.fingers.values()];
    const [a, b] = all;
    if (all.length < 2) return { ...a, gap: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  grab(moved) {
    this.drag = { ...this.touch(), view: this.view, zoom: this.zoom, moved };
  }

  pull() {
    const now = this.touch();
    const { x, y, gap, view, zoom } = this.drag;
    if (Math.hypot(now.x - x, now.y - y) > 6) this.drag.moved = true;
    if (!this.drag.moved) return;
    if (gap > 20 && now.gap > 20) {
      this.zoom = this.limit((zoom * now.gap) / gap);
      this.onZoom?.(this.zoom, MAX_ZOOM);
    }
    const degrees = 57.3 / (this.size.r * this.zoom);
    this.view = { lon: view.lon - ((now.x - x) * degrees) / Math.max(0.35, Math.cos(view.lat * RAD)), lat: clampLat(view.lat + (now.y - y) * degrees) };
    this.draw();
  }

  release(e) {
    this.fingers.delete(e.pointerId);
    // لو صباع واحد لسه موجود، يكمل لف من مكانه من غير نطة
    if (this.fingers.size) this.grab(true);
    else this.drag = null;
  }

  limit(zoom) {
    return Math.max(1, Math.min(MAX_ZOOM, zoom));
  }

  setZoom(zoom) {
    this.zoom = this.limit(zoom);
    this.draw();
    this.onZoom?.(this.zoom, MAX_ZOOM);
  }

  zoomBy(times) {
    this.fly(this.view, this.limit(this.zoom * times));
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
    // على الشاشات القصيرة المكان في النص بالظبط، عشان اسمه ميستخباش ورا العنوان
    const lift = this.canvas.clientHeight < 340 ? 0 : 8;
    if (spot) this.fly({ lon: spot.lon, lat: clampLat(spot.lat - lift / this.zoom) });
    else this.draw();
  }

  fly(to, zoom = this.zoom) {
    cancelAnimationFrame(this.frame);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.view = to;
      return this.setZoom(zoom);
    }
    const from = this.view;
    const near = this.zoom;
    const turn = ((((to.lon - from.lon + 540) % 360) + 360) % 360) - 180;
    let start;
    const step = (t) => {
      start ??= t;
      const k = Math.min(1, (t - start) / 1000);
      const ease = 1 - (1 - k) ** 3;
      this.view = { lon: from.lon + turn * ease, lat: from.lat + (to.lat - from.lat) * ease };
      this.setZoom(near + (zoom - near) * ease);
      if (k < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  project(lon, sinLat, cosLat) {
    const d = lon - this.view.lon * RAD;
    const s = Math.sin(this.view.lat * RAD);
    const c = Math.cos(this.view.lat * RAD);
    const { cx, cy } = this.size;
    const r = this.size.r * this.zoom;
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
    if (near && near.d < 26) return this.onPick(near.spot.name);
    // دوستين ورا بعض على مكان فاضي بيقربوا
    if (e.timeStamp - (this.lastTap ?? -1e3) < 320) this.zoomBy(1.8);
    this.lastTap = e.timeStamp;
  }

  draw() {
    if (!this.size) return;
    const g = this.canvas.getContext("2d");
    const { cx, cy } = this.size;
    const r = this.size.r * this.zoom;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const inView = (p, edge) => p.x > -edge && p.x < width + edge && p.y > -edge && p.y < height + edge;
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
    const near = this.zoom >= NEAR;
    const dot = (this.size.r / 172) * (near ? 0.62 * this.zoom ** 0.75 : this.zoom ** 0.8);
    for (const [lon, sinLat, cosLat] of near ? DENSE : COARSE) {
      const p = this.project(lon, sinLat, cosLat);
      if (p.z <= 0.03 || !inView(p, 8)) continue;
      g.globalAlpha = 0.25 + 0.75 * p.z;
      disc(p.x, p.y, dot * (0.9 + 1.5 * p.z));
    }
    g.globalAlpha = 1;
    const active = this.spots.find((s) => s.name === this.selected);
    for (const spot of this.spots) if (spot.heat) this.heat(g, spot);
    for (const spot of [...this.spots.filter((s) => s !== active).reverse(), active].filter(Boolean)) {
      const { x, y, z } = this.at(spot);
      if (z <= 0.05 || !inView({ x, y }, 40)) continue;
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
    if (near) this.names(g, inView, active);
  }

  // كل ما الأخبار أكتر، النور أوسع وأقوى
  heat(g, spot) {
    const { x, y, z } = this.at(spot);
    if (z <= 0.05) return;
    const size = (16 + 11 * Math.sqrt(spot.count)) * Math.min(1.8, this.zoom ** 0.5);
    const light = g.createRadialGradient(x, y, 0, x, y, size);
    light.addColorStop(0, `rgba(255,96,56,${Math.min(0.85, 0.3 + spot.count * 0.05) * Math.min(1, z * 2)})`);
    light.addColorStop(1, "rgba(255,96,56,0)");
    g.fillStyle = light;
    g.fillRect(x - size, y - size, size * 2, size * 2);
  }

  // أسماء الأماكن لما تقرّب: اللي فيها أخبار الأول، وبعدها باقي الدول، من غير ما اسم يركب على اسم
  names(g, inView, active) {
    const taken = [];
    const overlaps = (b) => taken.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    if (active) {
      const { x, y } = this.at(active);
      taken.push({ x: x - 70, y: y - 70, w: 140, h: 84 });
    }
    const news = new Set(this.spots.map((s) => s.name));
    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 4;
    g.strokeStyle = "rgba(5,12,22,.8)";
    const others = this.zoom >= 2.2 ? NAMES.filter((p) => !news.has(p.name)) : [];
    for (const place of [...this.spots.filter((s) => s !== active), ...others]) {
      const p = this.at(place);
      if (p.z < 0.2 || !inView(p, 0)) continue;
      const important = news.has(place.name);
      g.font = `600 ${important ? 13 : 11}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
      const w = g.measureText(place.name).width;
      const y = p.y + (important ? 18 : 0);
      const box = { x: p.x - w / 2 - 3, y: y - 9, w: w + 6, h: 18 };
      if (overlaps(box)) continue;
      taken.push(box);
      g.strokeText(place.name, p.x, y);
      g.fillStyle = important ? "#fff" : "#8fb0d2";
      g.fillText(place.name, p.x, y);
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
