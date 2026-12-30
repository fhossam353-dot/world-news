// بيانات الخريطة من Natural Earth، وبيعملها tools/map.py. بتتحمل مرة واحدة لكل الشاشات
const RAD = Math.PI / 180;
const CHUNK = 40;

// جيب كل زاوية جاهز: الأرقام في الملف مئات من الدرجة
let table;
const sin = (hundredths) => table[hundredths + 36000];
function prepare() {
  table = new Float64Array(72001);
  for (let i = 0; i <= 72000; i++) table[i] = Math.sin(((i - 36000) / 100) * RAD);
}

// الخطوط متقسمة حتت صغيرة، وكل حتة معاها مركزها وحجمها عشان نرسم اللي باين بس
function decode(buffer, level) {
  const data = new DataView(buffer);
  const lines = data.getUint32(0, true);
  // كل حتة جديدة بتعيد آخر نقطة من اللي قبلها، فبنسيب مكان زيادة
  const points = new Float32Array(Math.ceil((buffer.byteLength / 5) * 3 * (1 + 2 / CHUNK)) + lines * 3);
  const chunks = [];
  let end = 0;
  let at = 4;
  for (let left = lines; left; left--) {
    const [kind, a, b, n] = [data.getUint8(at), data.getUint8(at + 1), data.getUint8(at + 2), data.getUint16(at + 4, true)];
    const spots = at + 6;
    const ranks = spots + n * 4;
    at = ranks + n;
    let from = end;
    const close = () => {
      if (end - from > 1) chunks.push(measure(points, { kind, a, b, from, to: end }));
    };
    for (let i = 0; i < n; i++) {
      if (data.getUint8(ranks + i) > level) continue;
      const lon = data.getInt16(spots + i * 4, true);
      const lat = data.getInt16(spots + i * 4 + 2, true);
      const flat = sin(lat + 9000);
      points[end * 3] = flat * sin(lon + 9000);
      points[end * 3 + 1] = flat * sin(lon);
      points[end * 3 + 2] = sin(lat);
      end++;
      if (end - from === CHUNK) {
        close();
        points.copyWithin(end * 3, end * 3 - 3, end * 3);
        from = end;
        end++;
      }
    }
    close();
  }
  return { points: points.slice(0, end * 3), chunks };
}

function measure(points, chunk) {
  let [x, y, z] = [0, 0, 0];
  for (let i = chunk.from * 3; i < chunk.to * 3; i += 3) {
    x += points[i];
    y += points[i + 1];
    z += points[i + 2];
  }
  const length = Math.hypot(x, y, z) || 1;
  [x, y, z] = [x / length, y / length, z / length];
  let near = 1;
  for (let i = chunk.from * 3; i < chunk.to * 3; i += 3) near = Math.min(near, x * points[i] + y * points[i + 1] + z * points[i + 2]);
  return { ...chunk, x, y, z, reach: Math.acos(Math.max(-1, near)) };
}

async function countryGrid() {
  const picture = await createImageBitmap(await (await fetch("countries.png")).blob());
  const { width, height } = picture;
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(picture, 0, 0);
  const pixels = g.getImageData(0, 0, width, height).data;
  const ids = new Uint8Array(width * height);
  for (let i = 0; i < ids.length; i++) ids[i] = pixels[i * 4];
  return (lon, lat) => {
    const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / 360 * width);
    const y = Math.min(height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * height)));
    return ids[y * width + x];
  };
}

let loading;
export const loadMap = () =>
  (loading ??= Promise.all([fetch("map.bin").then((r) => r.arrayBuffer()), fetch("map.json").then((r) => r.json())]).then(([bin, names]) => {
    prepare();
    const levels = [];
    let grid;
    const map = {
      // تفاصيل كل درجة زوم بتتجهز أول مرة نحتاجها
      level: (i) => (levels[i] ??= decode(bin, i)),
      // رقم الدولة في الصورة هو ترتيبها هنا + 1
      countries: names.countries.map(([code, name, lon, lat, rank, size], i) => ({ id: i + 1, code, name, lon, lat, rank, size })),
      cities: names.cities.map(([name, lon, lat, rank]) => ({ name, lon, lat, rank })),
      idAt: () => 0,
      // الصورة اللي بتقول الدوسة على أنهي دولة. الخريطة بس اللي محتاجاها
      touchable: () => (grid ??= countryGrid().then((idAt) => (map.idAt = idAt), (e) => console.warn("countries:", e.message))),
    };
    return map;
  }));
