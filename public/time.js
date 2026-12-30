// مكتوبة هنا بدل Intl، لأن تجهيزه بيوقف الشاشة على الموبايلات الضعيفة
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const two = (n) => String(n).padStart(2, "0");
const clock = (t) => `${two(new Date(t).getHours())}:${two(new Date(t).getMinutes())}`;
const week = (t) => DAYS[new Date(t).getDay()];
export const day = (t) => `${week(t)}، ${new Date(t).getDate()} ${MONTHS[new Date(t).getMonth()]}`;
// 5230.5 بتبقى 5,230.50
export const money = (value, digits = 0) => value.toFixed(digits).replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ",");

const start = (t) => new Date(t).setHours(0, 0, 0, 0);
const daysAgo = (date, now = Date.now()) => Math.round((start(now) - start(date)) / 864e5);

// العدد بالمصري: خبر واحد، خبرين، 3 أخبار، 11 خبر
export const counted = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : n > 2 && n < 11 ? `${n} ${few}` : `${n} ${many}`);
export const stories = (n) => counted(n, ["خبر واحد", "خبرين", "أخبار", "خبر"]);
const minutes = (n) => counted(n, ["دقيقة", "دقيقتين", "دقايق", "دقيقة"]);

export function when(date) {
  if (!date) return "";
  const days = daysAgo(date);
  return days < 1 ? clock(date) : days === 1 ? "امبارح" : week(date);
}

export function ago(date, now = Date.now()) {
  if (!date) return "";
  const passed = Math.floor((now - date) / 6e4);
  if (passed < 1) return "دلوقتي";
  if (passed < 60) return `من ${minutes(passed)}`;
  const hours = Math.floor(passed / 60);
  if (hours < 12 || daysAgo(date, now) < 1) return `من ${counted(hours, ["ساعة", "ساعتين", "ساعات", "ساعة"])}`;
  return daysAgo(date, now) === 1 ? "امبارح" : week(date);
}

export const dayName = (date) => (daysAgo(date) < 1 ? "النهارده" : daysAgo(date) === 1 ? "امبارح" : day(date));
export const readingTime = (words) => `قراية ${minutes(Math.max(1, Math.round(words / 180)))}`;
