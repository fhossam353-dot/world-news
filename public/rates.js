import { store } from "./store.js";

const OUNCE = 31.1034768;
const FRESH = { usd: 6 * 36e5, gold: 30 * 6e4 };
const READ = {
  usd: (data) => data.rates?.EGP,
  gold: (data) => data.spot_usd_oz,
};

// السعر العالمي بالجنيه: مش سعر الصاغة، اللي بيزود المصنعية وفرق السوق
export function table({ usd, gold }) {
  if (!(usd > 0)) return [];
  const rows = [["الدولار", usd, "جنيه"]];
  if (!(gold > 0)) return rows;
  const gram = (gold / OUNCE) * usd;
  return [...rows, ["دهب 24", gram, "جنيه/جرام"], ["دهب 21", (gram * 21) / 24, "جنيه/جرام"], ["دهب 18", (gram * 18) / 24, "جنيه/جرام"], ["الأوقية", gold, "دولار"]];
}

async function one(id, now) {
  const saved = store.get(`rate:${id}`, null);
  if (saved && now - saved.at < FRESH[id]) return saved.value;
  try {
    const res = await fetch(`api/rates?id=${id}`);
    const value = res.ok ? READ[id](await res.json()) : null;
    if (!(value > 0)) throw new Error(id);
    store.set(`rate:${id}`, { at: now, value });
    return value;
  } catch {
    // سعر قديم لحد يومين أحسن من مفيش، وبعد كده بيبقى مضلل
    return saved && now - saved.at < 48 * 36e5 ? saved.value : null;
  }
}

export async function loadRates(now = Date.now()) {
  const [usd, gold] = await Promise.all([one("usd", now), one("gold", now)]);
  return table({ usd, gold });
}
