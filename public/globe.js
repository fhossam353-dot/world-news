import { CATEGORIES } from "./news.js";
import { earth } from "./earth.js";
import { loadMap } from "./map.js";

const RAD = Math.PI / 180;
const MAX_ZOOM = 14;
const TOP = 82;
const COAST = 0;
const DISPUTED = 2;
const HALO = "rgba(4,10,20,.78)";

const clampLat = (lat) => Math.max(-TOP, Math.min(TOP, lat));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const point = ({ lon, lat }) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];

/*
 * تلات أشكال:
 * - كرة بتتلف باللمس (صفحة الخريطة). frame بيحدد مكانها لو في حاجة مغطية جزء من الشاشة
 * - أفق (horizon): الأرض من الفضا والدولة في النص، ومفيش لمس. limb هو أول الأرض وaim مكان الدولة، بالبكسل
 * - صورة ثابتة (still): بتترسم مرة واحدة على الـ canvas نفسه وبتتحرك مع الصفحة
 */
export class Globe {
  constructor(canvas, { onPick = () => {}, onCountry = null, frame = null, horizon = null, still = false, ratio = 0 } = {}) {
    this.canvas = canvas;
    this.onPick = onPick;
    this.onCountry = onCountry;
    this.frame = frame;
    this.horizon = horizon;
    this.still = still;
    this.fixed = ratio;
    this.view = { lon: 28, lat: 24 };
    this.spots = [];
    this.selected = null;
    this.land = null; // كود الدولة اللي حدودها منورة
    this.zoom = 1;
    this.fingers = new Map();
    this.widths = new Map();
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.fonts?.ready.then(() => (this.widths.clear(), this.draw()));
    earth().onReady.add(() => this.draw());
    loadMap().then(
      (map) => {
        this.map = map;
        if (this.size && this.onCountry) map.touchable();
        this.draw();
      },
      (e) => console.warn("map:", e.message),
    );
    if (horizon || still) return;
    canvas.addEventListener("pointerdown", (e) => {
      cancelAnimationFrame(this.moving);
      this.flying = false;
      canvas.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      this.grab(this.fingers.size > 1);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.fingers.has(e.pointerId) || !this.drag) return;
      this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      this.pull(e.timeStamp);
    });
    canvas.addEventListener("pointerup", (e) => {
      const { moved } = this.drag ?? {};
      if (this.drag && !moved) this.tap(e);
      this.release(e);
    });
    canvas.addEventListener("pointercancel", (e) => this.release(e));
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        cancelAnimationFrame(this.moving);
        this.flying = false;
        this.zoomAt({ x: e.offsetX, y: e.offsetY }, this.zoom * Math.exp(-e.deltaY / 400));
      },
      { passive: false },
    );
  }

  /* اللمس: صباع بيلف الكرة وبتكمل لف لوحدها شوية، وصباعين بيقربوا على المكان اللي بينهم */
  touch() {
    const all = [...this.fingers.values()];
    const [a, b] = all;
    if (all.length < 2) return { ...a, gap: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  grab(moved) {
    const now = this.touch();
    this.drag = { ...now, view: this.view, zoom: this.zoom, moved, under: now.gap ? this.under(now) : null, trail: [] };
  }

  pull(time) {
    const now = this.touch();
    const { x, y, gap, view, zoom, under, trail } = this.drag;
    if (Math.hypot(now.x - x, now.y - y) > 7) this.drag.moved = true;
    if (!this.drag.moved) return;
    if (gap > 20 && now.gap > 20) {
      this.zoom = this.limit((zoom * now.gap) / gap);
      this.onZoom?.(this.zoom, MAX_ZOOM);
      if (under) {
        this.hold(under, now);
        return this.draw();
      }
    }
    const degrees = this.degrees();
    this.view = { lon: view.lon - ((now.x - x) * degrees) / Math.max(0.3, Math.cos(view.lat * RAD)), lat: clampLat(view.lat + (now.y - y) * degrees) };
    trail.push({ time, ...this.view });
    while (trail.length > 2 && time - trail[0].time > 90) trail.shift();
    this.draw();
  }

  release(e) {
    this.fingers.delete(e.pointerId);
    // لو صباع واحد لسه موجود، يكمل لف من مكانه من غير نطة
    if (this.fingers.size) return this.grab(true);
    const trail = this.drag?.trail ?? [];
    this.drag = null;
    const [first, end] = [trail[0], trail.at(-1)];
    if (e.type === "pointerup" && first && end.time - first.time > 15 && e.timeStamp - end.time < 60 && !calm()) this.glide((end.lon - first.lon) / (end.time - first.time), (end.lat - first.lat) / (end.time - first.time));
  }

  glide(lon, lat) {
    let last;
    const step = (t) => {
      const passed = Math.min(40, t - (last ?? t));
      last = t;
      const slow = Math.exp(-passed / 320);
      lon *= slow;
      lat *= slow;
      this.view = { lon: this.view.lon + lon * passed, lat: clampLat(this.view.lat + lat * passed) };
      this.draw();
      if (Math.hypot(lon, lat) > 0.12 * this.degrees()) this.moving = requestAnimationFrame(step);
    };
    this.moving = requestAnimationFrame(step);
  }

  degrees() {
    return 57.3 / (this.size.r * this.zoom);
  }

  limit(zoom) {
    return clamp(zoom, 1, MAX_ZOOM);
  }

  setZoom(zoom) {
    this.zoom = this.limit(zoom);
    this.draw();
    this.onZoom?.(this.zoom, MAX_ZOOM);
  }

  // المكان اللي تحت الصباع بيفضل تحته والزوم بيتغير
  zoomAt(spot, zoom) {
    const under = this.under(spot);
    this.setZoom(zoom);
    if (under) this.hold(under, spot);
  }

  hold(place, spot) {
    for (let i = 0; i < 4; i++) {
      const now = this.under(spot);
      if (!now) return;
      const turn = ((((place.lon - now.lon + 540) % 360) + 360) % 360) - 180;
      this.view = { lon: this.view.lon + turn, lat: clampLat(this.view.lat + place.lat - now.lat) };
    }
  }

  zoomBy(times) {
    this.fly(this.view, this.limit(this.zoom * times), 450);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    // الأسامي بس هي اللي محتاجة أعلى دقة، وهي على الخريطة
    const ratio = this.fixed || Math.min(this.horizon || this.still ? 2 : 3, window.devicePixelRatio || 1);
    // الصورة الثابتة اللي اترسمت خلاص مش محتاجة تترسم تاني لما الصفحة تظهر
    if (this.still && this.done && this.size.w === w && this.size.h === h) return;
    this.ratio = ratio;
    const [wide, high] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (this.canvas.width !== wide || this.canvas.height !== high) Object.assign(this.canvas, { width: wide, height: high });
    if (this.onCountry) this.map?.touchable();
    if (this.horizon) this.size = { w, h, cx: w / 2, cy: h, r: 100, room: w };
    else this.size = { w, h, cx: w / 2, cy: h * 0.56, r: Math.min(w * 0.44, h * 0.42), room: Math.min(w, h), ...this.frame?.(w, h) };
    if (this.place) this.aim(this.place, false);
    this.paint();
    this.onSize?.();
  }

  setSpots(spots) {
    this.spots = spots.map((s) => ({ ...s, at: point(s) }));
    this.draw();
  }

  focus(name, zoom) {
    this.selected = name;
    const spot = this.spots.find((s) => s.name === name);
    // على الشاشات القصيرة المكان في النص بالظبط، عشان اسمه ميستخباش ورا العنوان
    const lift = this.canvas.clientHeight < 340 ? 0 : 8;
    if (spot) this.fly({ lon: spot.lon, lat: clampLat(spot.lat - lift / this.zoom) }, zoom);
    else this.draw();
  }

  // بيروح للدولة ويقرّب لحد ما تبان كلها، ولو المستخدم مقرّب أكتر بيسيب الزوم زي ما هو
  visit(country) {
    this.land = country.code;
    const fit = this.size.room / 2 / (Math.max(3, country.size) * RAD * this.size.r);
    this.fly({ lon: country.lon, lat: clampLat(country.lat) }, this.limit(Math.max(this.zoom, Math.min(fit, 5))));
  }

  // للصورة الثابتة: المكان في النص
  show(place, zoom) {
    Object.assign(this, { view: { lon: place.lon, lat: clampLat(place.lat) }, land: place.code, zoom });
    this.draw();
  }

  // وضع الأفق: بيروح لمكان، والبعد حسب حجم الدولة (size، بالدرجات) عشان تبان كلها
  aim(place, move = true) {
    this.place = place;
    this.land = place.code ?? null;
    if (!this.size) return;
    const { w } = this.size;
    const { limb, aim } = this.horizon;
    const size = place.size ?? 9;
    const wide = clamp((w * 0.55) / (Math.max(1, size) * RAD), w * 1.15, w * (size < 4 ? 3 : 2.15));
    const angle = Math.asin(clamp((limb + wide - aim) / wide, 0, 1)) / RAD;
    const to = { lon: place.lon, lat: clampLat(place.lat - angle) };
    const zoom = this.limit(wide / this.size.r);
    if (move && this.seen) return this.fly(to, zoom, 1500, (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2));
    // الشاشة اتحدثت والأرض لسه بتلف: تكمل لنفس المكان من غير نطة
    if (this.flying) return void (this.goal = { to, zoom });
    this.view = to;
    this.zoom = zoom;
    this.draw();
  }

  fly(to, zoom = this.zoom, time = 900, curve = (k) => 1 - (1 - k) ** 3) {
    cancelAnimationFrame(this.moving);
    this.flying = false;
    if (calm()) {
      this.view = to;
      return this.setZoom(zoom);
    }
    const from = this.view;
    const near = Math.log(this.zoom);
    this.goal = { to, zoom };
    this.flying = true;
    let start;
    let frames = 0;
    const step = (t) => {
      start ??= t;
      frames++;
      const { to, zoom } = this.goal;
      const turn = ((((to.lon - from.lon + 540) % 360) + 360) % 360) - 180;
      const k = Math.min(1, (t - start) / time);
      const ease = curve(k);
      this.flying = k < 1;
      this.view = { lon: from.lon + turn * ease, lat: from.lat + (to.lat - from.lat) * ease };
      this.setZoom(Math.exp(near + (Math.log(zoom) - near) * ease));
      if (k < 1) this.moving = requestAnimationFrame(step);
      else earth().judge((t - start) / frames);
    };
    this.moving = requestAnimationFrame(step);
  }

  /* التحويل بين الخريطة والشاشة */
  axes() {
    const [sl, cl] = [Math.sin(this.view.lon * RAD), Math.cos(this.view.lon * RAD)];
    const [sp, cp] = [Math.sin(this.view.lat * RAD), Math.cos(this.view.lat * RAD)];
    return { east: [-sl, cl, 0], north: [-sp * cl, -sp * sl, cp], front: [cp * cl, cp * sl, sp] };
  }

  project([x, y, z], { east, north, front } = this.axes()) {
    const { cx, cy } = this.size;
    const r = this.size.r * this.zoom;
    return {
      x: cx + (x * east[0] + y * east[1]) * r,
      y: cy - (x * north[0] + y * north[1] + z * north[2]) * r,
      z: x * front[0] + y * front[1] + z * front[2],
    };
  }

  under({ x, y }) {
    const { cx, cy } = this.size;
    const r = this.size.r * this.zoom;
    const [a, b] = [(x - cx) / r, (cy - y) / r];
    const d = a * a + b * b;
    if (d > 0.97) return null;
    const c = Math.sqrt(1 - d);
    const { east, north, front } = this.axes();
    const [px, py, pz] = [0, 1, 2].map((i) => a * east[i] + b * north[i] + c * front[i]);
    return { lon: Math.atan2(py, px) / RAD, lat: Math.asin(clamp(pz, -1, 1)) / RAD };
  }

  tap(e) {
    const spot = { x: e.offsetX, y: e.offsetY };
    // دوستين ورا بعض بيقربوا على نفس المكان
    if (e.timeStamp - (this.lastTap ?? -1e3) < 320) {
      this.lastTap = -1e3;
      const place = this.under(spot);
      return this.fly(place ?? this.view, this.limit(this.zoom * 2), 500);
    }
    this.lastTap = e.timeStamp;
    const axes = this.axes();
    const near = this.spots
      .map((s) => ({ s, p: this.project(s.at, axes) }))
      .filter(({ p }) => p.z > 0.05)
      .map(({ s, p }) => ({ s, d: Math.hypot(p.x - spot.x, p.y - spot.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 24) return this.onPick(near.s.name);
    const place = this.onCountry && this.map && this.under(spot);
    if (!this.onCountry || !this.map) return;
    this.onCountry(place ? (this.map.countries[this.map.idAt(place.lon, place.lat) - 1] ?? null) : null);
  }

  /* الرسم: مرة واحدة في كل فريم مهما اتطلب */
  draw() {
    this.asked ??= requestAnimationFrame(() => this.paint());
  }

  paint() {
    cancelAnimationFrame(this.asked);
    this.asked = undefined;
    if (!this.size || !this.canvas.clientWidth) return;
    // الصورة الثابتة بتترسم مرة واحدة، لما كل حاجتها تكون جاهزة
    if (this.still && !this.fixed && !(this.map && earth().settled)) return;
    const g = this.canvas.getContext("2d");
    const r = this.size.r * this.zoom;
    if (this.horizon) this.size.cy = this.horizon.limb + r;
    const { w, h, cx, cy } = this.size;
    const axes = this.axes();
    if (!this.still) {
      earth().under(this.canvas);
      Globe.live = this;
    }
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!earth().draw({ width: w, height: h, cx, cy, r, zoom: this.zoom, ...axes })) this.plain(g, cx, cy, r);
    else if (this.still) g.drawImage(earth().canvas, 0, 0, w, h);
    this.seen = earth().ready;
    if (this.map) this.lines(g, axes, r);
    const active = this.spots.find((s) => s.name === this.selected);
    for (const spot of this.spots) if (spot.heat) this.heat(g, spot, axes);
    const shown = [...this.spots.filter((s) => s !== active).reverse(), active].filter(Boolean).map((spot) => ({ spot, ...this.project(spot.at, axes) }));
    const visible = shown.filter((p) => p.z > 0.05 && this.inView(p, 40));
    for (const { spot, x, y } of visible) this.dot(g, spot, x, y, spot === active);
    if (!this.horizon && !this.still) this.names(g, axes, visible, active);
    // الصورة الثابتة استلفت رسمة الأرض، فالكرة اللي قدام المستخدم بتترسم تاني في نفس اللحظة
    if (this.still) {
      this.done = this.seen && Boolean(this.map);
      return Globe.live?.paint();
    }
    const top = visible.find((p) => p.spot === active);
    if (top && !this.horizon) this.label(g, top.x, top.y, active.count > 1 ? `${active.name} (${active.count})` : active.name);
  }

  inView(p, edge) {
    return p.x > -edge && p.x < this.size.w + edge && p.y > -edge && p.y < this.size.h + edge;
  }

  // من غير WebGL: بحر سادة، والحدود فوقه
  plain(g, cx, cy, r) {
    const glow = g.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.14);
    glow.addColorStop(0, "rgba(99,168,255,0.38)");
    glow.addColorStop(1, "rgba(99,168,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, this.size.w, this.size.h);
    g.beginPath();
    g.arc(cx, cy, r, 0, 7);
    g.fillStyle = "#0d2742";
    g.fill();
  }

  lines(g, { east, north, front }, r) {
    const { w, h, cx, cy } = this.size;
    const { points, chunks } = this.map.level(this.zoom < 2 || (this.horizon && this.flying) ? 0 : this.zoom < 5 ? 1 : 2);
    // أبعد زاوية باينة من نص الشاشة
    const corner = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) / r;
    const wide = corner >= 1 ? Math.PI / 2 : Math.asin(corner);
    const bright = new Set(this.map.countries.filter((c) => c.code && c.code === this.land).map((c) => c.id));
    const paths = { coast: new Path2D(), border: new Path2D(), disputed: new Path2D(), land: new Path2D() };
    for (const chunk of chunks) {
      const angle = Math.acos(clamp(chunk.x * front[0] + chunk.y * front[1] + chunk.z * front[2], -1, 1));
      if (angle > wide + chunk.reach) continue;
      const add = (path) => {
        let on = false;
        for (let i = chunk.from * 3; i < chunk.to * 3; i += 3) {
          const [x, y, z] = [points[i], points[i + 1], points[i + 2]];
          if (x * front[0] + y * front[1] + z * front[2] < 0.02) {
            on = false;
            continue;
          }
          const sx = cx + (x * east[0] + y * east[1]) * r;
          const sy = cy - (x * north[0] + y * north[1] + z * north[2]) * r;
          if (on) path.lineTo(sx, sy);
          else path.moveTo(sx, sy);
          on = true;
        }
      };
      add(chunk.kind === COAST ? paths.coast : chunk.kind === DISPUTED ? paths.disputed : paths.border);
      if (bright.has(chunk.a) || bright.has(chunk.b)) add(paths.land);
    }
    const thick = clamp(0.75 + Math.log2(this.zoom) * 0.22, 0.75, 1.5);
    g.lineJoin = g.lineCap = "round";
    const stroke = (path, color, width, dash = []) => {
      g.setLineDash(dash);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke(path);
    };
    stroke(paths.coast, "rgba(190,224,255,.5)", thick * 0.8);
    stroke(paths.border, "rgba(6,12,22,.35)", thick + 1.6);
    stroke(paths.border, "rgba(255,255,255,.72)", thick);
    stroke(paths.disputed, "rgba(255,255,255,.72)", thick, [4, 4]);
    if (bright.size) {
      stroke(paths.land, "rgba(255,192,67,.28)", thick + 5);
      stroke(paths.land, "#ffc043", thick + 1);
    }
    g.setLineDash([]);
  }

  dot(g, spot, x, y, active) {
    const color = CATEGORIES[spot.cat].bright;
    const circle = (radius, fill) => {
      g.beginPath();
      g.arc(x, y, radius, 0, 7);
      g.fillStyle = fill;
      g.fill();
    };
    if (active) {
      g.globalAlpha = 0.3;
      circle(24, color);
      g.globalAlpha = 0.45;
      circle(15, color);
      g.globalAlpha = 1;
    }
    const size = active ? 8 : Math.min(8, 4 + spot.count * 0.5);
    circle(size + 2, "rgba(4,10,20,.75)");
    circle(size + 0.5, "#fff");
    circle(size - 1, color);
  }

  // كل ما الأخبار أكتر، النور أوسع وأقوى
  heat(g, spot, axes) {
    const { x, y, z } = this.project(spot.at, axes);
    if (z <= 0.05) return;
    const size = (12 + 7 * Math.sqrt(Math.min(40, spot.count))) * Math.min(2.2, this.zoom ** 0.6);
    const light = g.createRadialGradient(x, y, 0, x, y, size);
    const power = Math.min(0.9, 0.4 + spot.count * 0.05) * Math.min(1, z * 2);
    light.addColorStop(0, `rgba(255,58,30,${power})`);
    light.addColorStop(0.45, `rgba(255,70,36,${power * 0.55})`);
    light.addColorStop(1, "rgba(255,70,36,0)");
    g.fillStyle = light;
    g.fillRect(x - size, y - size, size * 2, size * 2);
  }

  // الأسماء بالترتيب: المختار، دول فيها أخبار، باقي الدول من الأكبر، وبعدها المدن. واللي ملوش مكان مبيترسمش
  names(g, axes, visible, active) {
    const taken = [];
    const free = (b) => !taken.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.strokeStyle = HALO;
    const write = (text, x, y, size, weight, color, under = 0) => {
      const font = `${weight} ${size}px Beiruti, Tahoma, sans-serif`;
      const id = `${size}${weight}${text}`;
      g.font = font;
      if (!this.widths.has(id)) this.widths.set(id, g.measureText(text).width);
      const width = this.widths.get(id);
      const box = { x: x - width / 2 - 4, y: y + under - size * 0.75, w: width + 8, h: size * 1.5 };
      if (!free(box)) return false;
      taken.push(box);
      g.lineWidth = size > 13 ? 4 : 3.2;
      g.strokeText(text, x, y + under);
      g.fillStyle = color;
      g.fillText(text, x, y + under);
      return true;
    };
    for (const { spot, x, y } of visible) taken.push(spot === active ? { x: x - 66, y: y - 68, w: 132, h: 80 } : { x: x - 9, y: y - 9, w: 18, h: 18 });
    const depth = Math.log2((this.size.r * this.zoom) / 165) + 2;
    const news = new Set(this.spots.map((s) => s.name));
    const written = new Set(active ? [active.name] : []);
    const seen = (place, least) => {
      const p = this.project((place.at ??= point(place)), axes);
      return p.z > least && this.inView(p, 0) ? p : null;
    };
    const country = (c) => {
      const p = c.name && !written.has(c.name) && seen(c, 0.3);
      if (!p) return;
      const mine = c.code === this.land;
      const loud = mine || news.has(c.name);
      const size = Math.round(clamp(11 + (depth - c.rank) * 1.3, 11, loud ? 17 : 16));
      if (write(c.name, p.x, p.y, size, loud ? 700 : 600, mine ? "#ffd27a" : loud ? "#fff" : "#dbe8f5")) written.add(c.name);
    };
    const countries = this.map?.countries ?? [];
    countries.filter((c) => c.code && c.code === this.land).forEach(country);
    countries.filter((c) => news.has(c.name) && c.rank <= depth + 1.2).forEach(country);
    for (const { spot, x, y } of this.zoom >= 1.7 ? visible : []) {
      if (!written.has(spot.name) && write(spot.name, x, y, 13, 700, "#fff", 19)) written.add(spot.name);
    }
    (this.ranked ??= this.map && [...countries].sort((a, b) => a.rank - b.rank))?.forEach((c) => c.rank <= depth + 0.4 && country(c));
    const most = this.zoom < 2.6 ? -1 : this.zoom < 4 ? 1 : this.zoom < 6 ? 3 : this.zoom < 8.5 ? 4 : 9;
    for (const city of this.map?.cities ?? []) {
      if (city.rank > most || written.has(city.name)) continue;
      const p = seen(city, 0.3);
      if (!p || !write(city.name, p.x, p.y, 11.5, 500, "#c3d5e8", 12)) continue;
      written.add(city.name);
      g.beginPath();
      g.arc(p.x, p.y, 2.2, 0, 7);
      g.fillStyle = "#fff";
      g.strokeStyle = HALO;
      g.lineWidth = 2;
      g.stroke();
      g.fill();
    }
  }

  label(g, x, y, text) {
    g.font = "700 18px Beiruti, Tahoma, sans-serif";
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
