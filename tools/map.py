#!/usr/bin/env python3
"""بيعمل ملفات الخريطة من بيانات Natural Earth (ملكية عامة).

الاستخدام: python3 -I tools/map.py <مجلد natural-earth-vector/geojson>

- public/map.bin        السواحل والحدود، وكل نقطة معاها مستوى التفاصيل بتاعها
- public/map.json       أسماء الدول والمدن بالعربي ومكان كل اسم
- public/countries.png  رقم الدولة في كل نقطة، عشان الدوسة على الدولة

الحدود من ملف وجهة النظر المصرية (countries_egy). الخطوط المختلف عليها بتترسم متقطعة.
"""
import json
import re
import struct
import sys
from collections import defaultdict
from math import cos, hypot, radians
from pathlib import Path

from PIL import Image, ImageDraw

SOURCE = Path(sys.argv[1])
PUBLIC = Path(__file__).resolve().parent.parent / "public"
LEVELS = [0.22, 0.05, 0.014]  # بالدرجات: بعيد، متوسط، قريب
WIDTH = 2048

# مناطق صغيرة جوه دولها، من غير حدود لوحدها
INSIDE = {"Baykonur Cosmodrome": "Kazakhstan", "US Naval Base Guantanamo Bay": "Cuba", "Cyprus No Mans Area": "Cyprus", "Northern Cyprus": "Cyprus"}
CODES = {"EG": "egypt", "US": "us"}
NAMES = {
    "EG": "مصر", "US": "أمريكا", "BE": "بلجيكا", "PS": "فلسطين", "CD": "الكونغو الديمقراطية", "CG": "الكونغو برازافيل", "CF": "أفريقيا الوسطى",
    "CI": "كوت ديفوار", "GB": "بريطانيا", "MO": "ماكاو", "AX": "جزر أولاند",
}
CITIES = {
    "El Mansura": "المنصورة", "Giza": "الجيزة", "El Kharga": "الخارجة", "Suez": "السويس", "Matruh": "مرسى مطروح", "Washington, D.C.": "واشنطن",
    "New York": "نيويورك", "Al Khalil": "الخليل", "Nur-Sultan": "أستانا",
}
UNLABELLED = {"Bir Tawil", "Siachen Glacier", "Dhekelia Sovereign Base Area", "Akrotiri Sovereign Base Area", "Brazilian Island", "Southern Patagonian Ice Field", "Indian Ocean Territories"}


def load(name):
    return json.loads((SOURCE / name).read_text())["features"]


def key(point):
    return round(point[0], 4), round(point[1], 4)


def polygons(geometry):
    return [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]


countries = [f for f in load("ne_10m_admin_0_countries_egy.geojson")]
ids = {}
for f in countries:
    if f["properties"]["ADMIN"] not in INSIDE:
        ids[f["properties"]["ADMIN"]] = len(ids) + 1
owner = lambda f: ids[INSIDE.get(f["properties"]["ADMIN"], f["properties"]["ADMIN"])]
assert len(ids) < 256

# الخطوط المختلف عليها
disputed = set()
for f in load("ne_10m_admin_0_boundary_lines_land.geojson"):
    p = f["properties"]
    kind = p["FCLASS_EG"] or p["FEATURECLA"]
    if re.match("Disputed|Line of control|Indefinite|Indeterminant|Unrecognized", kind):
        g = f["geometry"]
        for line in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
            disputed.update(key(p) for p in line)

# كل ضلع: لو بين دولتين يبقى حدود، ولو عند دولة واحدة يبقى ساحل
edges = defaultdict(set)
holes = set()
image = Image.new("L", (WIDTH, WIDTH // 2), 0)
draw = ImageDraw.Draw(image)
pixel = lambda p: ((p[0] + 180) / 360 * WIDTH, (90 - p[1]) / 180 * WIDTH / 2)
for f in sorted(countries, key=lambda f: f["properties"]["ADMIN"] in INSIDE):
    me = owner(f)
    for rings in polygons(f["geometry"]):
        draw.polygon([pixel(p) for p in rings[0]], fill=me)
        for n, ring in enumerate(rings):
            for a, b in zip(ring, ring[1:]):
                a, b = key(a), key(b)
                if n:
                    holes.add((min(a, b), max(a, b)))
                if a == b or (abs(a[0]) == 180 and a[0] == b[0]) or (a[1] < -89 and b[1] < -89):
                    continue
                edges[(min(a, b), max(a, b))].add(me)
# الدول اللي جوه دول تانية (ليسوتو، الفاتيكان) بتترسم فوق
for f in sorted(countries, key=lambda f: -f["properties"]["POP_EST"] if f["properties"]["POP_EST"] else 0):
    if f["properties"]["ADMIN"] in ("Lesotho", "Vatican", "San Marino", "eSwatini", "Gambia", "Monaco"):
        for rings in polygons(f["geometry"]):
            draw.polygon([pixel(p) for p in rings[0]], fill=owner(f))

walls = {}
for edge, sides in edges.items():
    sides = sorted(sides)
    if len(sides) == 1:
        # فراغ جوه الدولة ومفيهوش دولة تانية: بقايا في البيانات مش ساحل
        if edge not in holes:
            walls[edge] = (0, sides[0], 0)
    else:
        walls[edge] = (2 if edge[0] in disputed and edge[1] in disputed else 1, sides[0], sides[1])

# الأضلاع اللي بين داخل نفس الدولة (المناطق اللي اتضمت) مالهاش خط
inner = set()
for f in countries:
    if f["properties"]["ADMIN"] in INSIDE:
        for rings in polygons(f["geometry"]):
            for ring in rings:
                for a, b in zip(ring, ring[1:]):
                    inner.add((min(key(a), key(b)), max(key(a), key(b))))
seen = defaultdict(int)
for f in countries:
    if owner(f) in {ids[v] for v in INSIDE.values()}:
        for rings in polygons(f["geometry"]):
            for ring in rings:
                for a, b in zip(ring, ring[1:]):
                    seen[(min(key(a), key(b)), max(key(a), key(b)))] += 1
for edge in inner:
    if seen[edge] > 1 and walls.get(edge, (1,))[0] == 0:
        del walls[edge]

# بنوصل الأضلاع في خطوط طويلة بتقف عند أي تقاطع
around = defaultdict(list)
for (a, b), kind in walls.items():
    around[a].append((b, kind))
    around[b].append((a, kind))
stop = lambda p: len(around[p]) != 2 or around[p][0][1] != around[p][1][1]
used = set()


def walk(start, nxt, kind):
    line = [start, nxt]
    used.add((min(start, nxt), max(start, nxt)))
    while not stop(line[-1]):
        here = line[-1]
        step = next((n for n, _ in around[here] if (min(here, n), max(here, n)) not in used), None)
        if step is None:
            break
        used.add((min(here, step), max(here, step)))
        line.append(step)
    return kind, line


lines = []
for p in list(around):
    if stop(p):
        for n, kind in around[p]:
            if (min(p, n), max(p, n)) not in used:
                lines.append(walk(p, n, kind))
for (a, b), kind in walls.items():
    if (a, b) not in used:
        lines.append(walk(a, b, kind))


def weights(line):
    """أهمية كل نقطة: قد إيه الخط هيتغير لو اتشالت (Douglas-Peucker)."""
    out = [0.0] * len(line)
    spots = [(x * cos(radians(y)), y) for x, y in line]
    size = max(hypot(x - spots[0][0], y - spots[0][1]) for x, y in spots)
    out[0] = out[-1] = 99 if line[0] != line[-1] else size
    todo = [(0, len(line) - 1, size if line[0] == line[-1] else 99)]
    while todo:
        a, b, most = todo.pop()
        if b - a < 2:
            continue
        (ax, ay), (bx, by) = spots[a], spots[b]
        dx, dy = bx - ax, by - ay
        length = dx * dx + dy * dy
        far, at = -1, a
        for i in range(a + 1, b):
            x, y = spots[i][0] - ax, spots[i][1] - ay
            k = max(0, min(1, (x * dx + y * dy) / length)) if length else 0
            d = hypot(x - k * dx, y - k * dy)
            if d > far:
                far, at = d, i
        out[at] = min(far, most)
        todo += [(a, at, out[at]), (at, b, out[at])]
    return out


blob = bytearray()
count = 0
totals = [0, 0, 0]
for (kind, a, b), line in lines:
    ring = line[0] == line[-1]
    points = []
    for p, w in zip(line, weights(line)):
        # الجزر الصغيرة بتظهر لما يبقى حجمها باين
        level = next((i for i, t in enumerate(LEVELS) if w >= t * (2.5 if ring else 1)), None) if ring and p == line[0] else next((i for i, t in enumerate(LEVELS) if w >= t), None)
        if level is not None:
            points.append((round(p[0] * 100), round(p[1] * 100), level))
    if len(points) < 2 or (ring and len(points) < 4):
        continue
    first = max(points[0][2], points[-1][2])
    points = [(x, y, max(level, first)) for x, y, level in points] if ring else points
    while points:
        part, points = points[:65535], points[65535:]
        blob += struct.pack("<BBBBH", kind, a, b, 0, len(part))
        blob += b"".join(struct.pack("<hh", x, y) for x, y, _ in part) + bytes(level for *_, level in part)
        count += 1
        for *_, level in part:
            for i in range(level, 3):
                totals[i] += 1
(PUBLIC / "map.bin").write_bytes(struct.pack("<I", count) + blob)
image.save(PUBLIC / "countries.png")

def extent(f):
    """عرض أكبر حتة في الدولة بالدرجات، عشان الزوم يجيبها كلها."""
    ring = max((rings[0] for rings in polygons(f["geometry"])), key=len)
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    return round(max((max(xs) - min(xs)) * cos(radians((max(ys) + min(ys)) / 2)), max(ys) - min(ys)), 1)


# الأسماء: نفس أسماء الدول في places.js لو موجودة
places = re.findall(r'\["([^"]+)", (-?[\d.]+), (-?[\d.]+), "(\w+)"', (PUBLIC / "places.js").read_text())
ours = {}
for name, _, _, code in places:
    ours.setdefault(code, name)
rows = []
for f in countries:
    p = f["properties"]
    if p["ADMIN"] in INSIDE:
        continue
    iso = p["ISO_A2_EH"] if p["ISO_A2_EH"] != "-99" else p["ISO_A2"]
    code = CODES.get(iso, iso.lower() if iso != "-99" else "")
    name = NAMES.get(iso) or ours.get(code) or re.sub(r"\s*\(.*?\)", "", p["NAME_AR"])
    # جزر صغيرة تابعة لدولة كبيرة ومالهاش كود لوحدها
    if code and any(r[0] == code for r in rows):
        name = ""
    rows.append([code, "" if p["ADMIN"] in UNLABELLED else name, round(p["LABEL_X"], 2), round(p["LABEL_Y"], 2), p["MIN_LABEL"], extent(f)])

cities = []
known = {name for name, *_ in places} | {r[1] for r in rows}
for f in load("ne_10m_populated_places.geojson"):
    p = f["properties"]
    capital = p["FEATURECLA"] in ("Admin-0 capital", "Admin-0 capital alt")
    egypt = p["ADM0NAME"] == "Egypt"
    rank = p["SCALERANK"]
    if not (capital or rank <= 3 or (egypt and rank <= 7) or (rank <= 4 and p["ADM0NAME"] in ("Sudan", "Libya", "Palestine", "Israel", "Syria", "Iraq", "Saudi Arabia", "Yemen", "Algeria", "Morocco", "Tunisia", "Lebanon", "Jordan", "Ukraine", "Russia", "Turkey", "Iran"))):
        continue
    name = CITIES.get(p["NAME"]) or re.sub(r"^مدينة |\s*\(.*?\)|،.*$", "", p["NAME_AR"]).strip()
    if name:
        cities.append([name, round(f["geometry"]["coordinates"][0], 2), round(f["geometry"]["coordinates"][1], 2), rank if not capital else min(rank, 3), int(capital)])
cities.sort(key=lambda c: (-c[4], c[3]))
(PUBLIC / "map.json").write_text(json.dumps({"countries": rows, "cities": cities}, ensure_ascii=False, separators=(",", ":")))

print(f"lines {count}, points per level {totals}, map.bin {len(blob) // 1024} KB")
print(f"countries {len(rows)}, cities {len(cities)}, kinds {[sum(k[0] == i for k, _ in lines) for i in range(3)]}")
missing = sorted({code for *_, code in places} - {r[0] for r in rows})
print("in places.js but not on the map:", missing)
