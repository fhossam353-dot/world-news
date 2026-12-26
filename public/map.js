// بيانات الخريطة من Natural Earth، وبيعملها tools/map.py. بتتحمل مرة واحدة لكل الشاشات
const RAD = Math.PI / 180;
const CHUNK = 40;

// الخطوط متقسمة حتت صغيرة، وكل حتة معاها مركزها وحجمها عشان نرسم اللي باين بس
function decode(buffer) {
  const data = new DataView(buffer);
  const levels = [0, 1, 2].map(() => ({ points: [], chunks: [] }));
  let at = 4;
  for (let left = data.getUint32(0, true); left; left--) {
    const [kind, a, b, n] = [data.getUint8(at), data.getUint8(at + 1), data.getUint8(at + 2), data.getUint16(at + 4, true)];
    const spots = at + 6;
    const ranks = spots + n * 4;
    at = ranks + n;
    levels.forEach(({ points, chunks }, level) => {
      let from = points.length / 3;
      let size = 0;
      const close = () => {
        if (size > 1) chunks.push(measure(points, { kind, a, b, from, to: from + size }));
      };
      for (let i = 0; i < n; i++) {
        if (data.getUint8(ranks + i) > level) continue;
        const lon = (data.getInt16(spots + i * 4, true) / 100) * RAD;
        const lat = (data.getInt16(spots + i * 4 + 2, true) / 100) * RAD;
        const point = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
        points.push(...point);
        if (++size === CHUNK) {
          close();
          from = points.length / 3;
          points.push(...point);
          size = 1;
        }
      }
      close();
    });
  }
  return levels.map(({ points, chunks }) => ({ points: Float32Array.from(points), chunks }));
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
  return (lon, lat) => {
    const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / 360 * width);
    const y = Math.min(height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * height)));
    return pixels[(y * width + x) * 4];
  };
}

let loading;
export const loadMap = () =>
  (loading ??= Promise.all([fetch("map.bin").then((r) => r.arrayBuffer()), fetch("map.json").then((r) => r.json()), countryGrid()]).then(([bin, names, idAt]) => ({
    levels: decode(bin),
    // رقم الدولة في الصورة هو ترتيبها هنا + 1
    countries: names.countries.map(([code, name, lon, lat, rank, size], i) => ({ id: i + 1, code, name, lon, lat, rank, size })),
    cities: names.cities.map(([name, lon, lat, rank]) => ({ name, lon, lat, rank })),
    idAt,
  })));
