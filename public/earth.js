import { store } from "./store.js";
import { app } from "./native.js";
import { breathe, idle, sleep } from "./pace.js";

// صورة الأرض من ناسا (Blue Marble) ملفوفة على كرة بـ WebGL. لو الموبايل مش بيدعمه، الكرة بتترسم بالحدود بس
const VERTEX = `#version 300 es
in vec2 spot;
void main() { gl_Position = vec4(spot, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D map;
uniform vec2 middle;
uniform float radius;
uniform float near;
uniform mat3 turn;
out vec4 color;
const float PI = 3.14159265;

// Catmull-Rom: بيخلي الصورة ناعمة لما تقرّب بدل المربعات
vec3 smoothly(vec2 uv) {
  vec2 size = vec2(textureSize(map, 0));
  vec2 at = uv * size;
  vec2 base = floor(at - .5) + .5;
  vec2 f = at - base;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f));
  vec2 w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f));
  vec2 w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2;
  vec2 a = (base - 1.) / size;
  vec2 b = (base + w2 / w12) / size;
  vec2 c = (base + 2.) / size;
  vec3 sum = textureLod(map, vec2(b.x, a.y), 0.).rgb * w12.x * w0.y
    + textureLod(map, vec2(a.x, b.y), 0.).rgb * w0.x * w12.y
    + textureLod(map, vec2(b.x, b.y), 0.).rgb * w12.x * w12.y
    + textureLod(map, vec2(c.x, b.y), 0.).rgb * w3.x * w12.y
    + textureLod(map, vec2(b.x, c.y), 0.).rgb * w12.x * w3.y;
  float all = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return clamp(sum / all, 0., 1.);
}

void main() {
  vec2 q = (gl_FragCoord.xy - middle) / radius;
  float d = length(q);
  // الغلاف الجوي بره الكرة
  float air = exp(-max(d - 1., 0.) * 16.) * .62;
  vec4 sky = vec4(vec3(.30, .58, 1.) * air, air * .55);
  // السما: مفيش أرض هنا، فمنحسبش حاجة. حافة صغيرة بتتساب عشان الحساب اللي على الجيران
  if (d > 1. + 4. / radius) { color = sky; return; }
  float z = sqrt(max(0., 1. - d * d));
  vec3 p = turn * vec3(q, z);
  float u = atan(p.y, p.x) / (2. * PI) + .5;
  float v = .5 - asin(clamp(p.z, -1., 1.)) / PI;
  float other = fract(u + .5);
  float ux = abs(dFdx(u)) < abs(dFdx(other)) ? dFdx(u) : dFdx(other);
  float uy = abs(dFdy(u)) < abs(dFdy(other)) ? dFdy(u) : dFdy(other);
  vec3 far = textureGrad(map, vec2(u, v), vec2(ux, dFdx(v)), vec2(uy, dFdy(v))).rgb;
  vec3 c = near > 2. ? mix(far, smoothly(vec2(u, v)), clamp(near - 2., 0., 1.)) : far;
  c = pow(c, vec3(.74));
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.12);
  c *= mix(1., .80, smoothstep(2.5, 8., near));
  float light = .66 + .44 * max(0., dot(vec3(q, z), normalize(vec3(-.45, .5, .75))));
  c *= light * mix(.62, 1., smoothstep(0., .55, z));
  c = mix(c, vec3(.42, .68, 1.), pow(1. - z, 3.2) * .62);
  color = mix(vec4(c, 1.), sky, smoothstep(1. - 1.2 / radius, 1. + 1.2 / radius, d));
}`;

const SHARP = 2; // كثافة الصورة، أعلى من كده تقيل من غير فرق باين
const SLOW = 34; // ملي ثانية للفريم: أبطأ من كده الحركة بتبان متقطعة
const BAND = 256;
// ذاكرة قليلة: الصورة الصغيرة كفاية
const SMALL = (navigator.deviceMemory ?? 4) <= 2;

class Earth {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "earth";
    this.canvas.setAttribute("aria-hidden", "true");
    this.ready = false;
    this.settled = false; // الصورة جهزت، أو اتأكدنا إنها مش هتيجي
    this.sharp = store.get("sharp", SHARP);
    this.slow = 0;
    this.onReady = new Set();
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.ready = false;
      this.changed();
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.texture = null;
      this.start();
    });
    this.start();
  }

  changed() {
    this.settled = true;
    this.canvas.hidden = !this.ready;
    this.onReady.forEach((tell) => tell());
  }

  async start() {
    try {
      // محرك الصفحات وقع قبل كده على الموبايل ده: الأرض بتترسم بالحدود بس، أخف بكتير
      const gl = app?.isLight?.() ? null : (this.gl ??= this.canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" }));
      if (!gl) return this.changed();
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const spot = gl.getAttribLocation(program, "spot");
      gl.enableVertexAttribArray(spot);
      gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
      this.at = Object.fromEntries(["middle", "radius", "near", "turn"].map((name) => [name, gl.getUniformLocation(program, name)]));
      const blob = await (await fetch("earth.jpg")).blob();
      // صورة صغيرة الأول عشان التطبيق يفتح بسرعة، والكبيرة بعدها على مهلها
      await this.upload(await createImageBitmap(blob, { resizeWidth: 2048, resizeHeight: 1024, resizeQuality: "high" }));
      this.ready = !gl.isContextLost();
      if (this.ready && !SMALL && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) this.sharpen(blob);
    } catch (e) {
      console.warn("earth:", e.message);
      this.ready = false;
    }
    this.changed();
  }

  async sharpen(blob) {
    try {
      await sleep(5000);
      await idle();
      await this.upload(await createImageBitmap(blob), true);
      if (this.ready) this.onReady.forEach((tell) => tell());
    } catch (e) {
      console.warn("earth:", e.message);
    }
  }

  // الصورة بتتبعت لكارت الشاشة شريط شريط، عشان الشاشة متقفش وهي بتتنقل
  async upload(picture, slowly = false) {
    const { gl } = this;
    const { width, height } = picture;
    const texture = gl.createTexture();
    const type = gl.TEXTURE_2D;
    gl.bindTexture(type, texture);
    gl.texStorage2D(type, Math.log2(width) + 1, gl.RGBA8, width, height);
    for (let y = 0; y < height; y += BAND) {
      await (slowly ? idle() : breathe());
      if (gl.isContextLost()) return picture.close();
      gl.bindTexture(type, texture);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
      gl.texSubImage2D(type, 0, 0, y, width, BAND, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.bindTexture(type, this.texture ?? texture);
    }
    picture.close();
    gl.bindTexture(type, texture);
    gl.generateMipmap(type);
    gl.texParameteri(type, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(type, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (this.texture) gl.deleteTexture(this.texture);
    this.texture = texture;
  }

  // حركتين بطيئتين ورا بعض والتطبيق فاضي: الموبايل ده محتاج صورة أخف
  judge(frame) {
    if (!this.ready || document.body.classList.contains("busy")) return;
    this.slow = frame > SLOW ? this.slow + 1 : 0;
    if (this.slow < 2 || this.sharp <= 1) return;
    this.slow = 0;
    this.sharp -= 0.5;
    store.set("sharp", this.sharp);
  }

  // صورة واحدة بتتنقل بين الشاشات بدل ما كل شاشة تحمّلها لوحدها
  under(canvas) {
    if (canvas.previousElementSibling !== this.canvas) canvas.before(this.canvas);
  }

  draw({ width, height, cx, cy, r, zoom, east, north, front }) {
    if (!this.ready) return false;
    const { gl, canvas, at } = this;
    const ratio = Math.min(this.sharp, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    gl.viewport(0, 0, w, h);
    gl.uniform2f(at.middle, cx * ratio, (height - cy) * ratio);
    gl.uniform1f(at.radius, r * ratio);
    gl.uniform1f(at.near, zoom);
    gl.uniformMatrix3fv(at.turn, false, [...east, ...north, ...front]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
}

let one;
export const earth = () => (one ??= new Earth());
