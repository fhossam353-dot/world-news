const ZONE = "ar-EG-u-nu-latn";
const clock = new Intl.DateTimeFormat(ZONE, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const week = new Intl.DateTimeFormat(ZONE, { weekday: "long" });
export const day = new Intl.DateTimeFormat(ZONE, { weekday: "long", day: "numeric", month: "long" });

const start = (t) => new Date(t).setHours(0, 0, 0, 0);
const daysAgo = (date, now = Date.now()) => Math.round((start(now) - start(date)) / 864e5);

// العدد بالمصري: خبر واحد، خبرين، 3 أخبار، 11 خبر
export const counted = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : n > 2 && n < 11 ? `${n} ${few}` : `${n} ${many}`);
export const stories = (n) => counted(n, ["خبر واحد", "خبرين", "أخبار", "خبر"]);
const minutes = (n) => counted(n, ["دقيقة", "دقيقتين", "دقايق", "دقيقة"]);

export function when(date) {
  if (!date) return "";
  const days = daysAgo(date);
  return days < 1 ? clock.format(date) : days === 1 ? "امبارح" : week.format(date);
}

export function ago(date, now = Date.now()) {
  if (!date) return "";
  const passed = Math.floor((now - date) / 6e4);
  if (passed < 1) return "دلوقتي";
  if (passed < 60) return `من ${minutes(passed)}`;
  const hours = Math.floor(passed / 60);
  if (hours < 12 || daysAgo(date, now) < 1) return `من ${counted(hours, ["ساعة", "ساعتين", "ساعات", "ساعة"])}`;
  return daysAgo(date, now) === 1 ? "امبارح" : week.format(date);
}

export const dayName = (date) => (daysAgo(date) < 1 ? "النهارده" : daysAgo(date) === 1 ? "امبارح" : day.format(date));
export const readingTime = (words) => `قراية ${minutes(Math.max(1, Math.round(words / 180)))}`;
