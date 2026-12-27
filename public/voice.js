// اختيار صوت القراية وسرعته: ورقة واحدة بتتفتح من المشغّل ومن صفحة الخبر ومن المزيد
import { el, openSheet, closeSheet, $ } from "./dom.js";
import { app, on, speech, speak, voice, setVoice, setSpeed, downloadVoice } from "./native.js";

export const VOICES = { man: "المذيع", woman: "المذيعة", phone: "صوت الموبايل" };
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
// العلامات دي بتخلي 1.5x تتكتب صح وسط العربي
export const speedText = (speed = voice.speed) => `\u2066${speed}x\u2069`;
export const voiceText = () => (app?.speak ? `${VOICES[voice.who]}، السرعة ${speedText()}` : `السرعة ${speedText()}`);

const SAMPLE = [{ title: "تجربة الصوت", text: "أهلاً بكم في أخبار العالم. هكذا سأقرأ لكم الأخبار." }];
const needsFile = () => Boolean(app?.downloadVoice) && voice.who !== "phone" && voice.state !== "ready";
const isOpen = () => !$("#sheet").hidden && Boolean($("#sheet .voices"));
let waiting = null; // اللي هيتقري أول ما ملف الصوت يخلص تنزيل

// الورقة مفتوحة قدامه، فالصوت الجديد بيبان على طول: يا في الخبر اللي بيتقري، يا في جملة تجربة
function pick(who) {
  setVoice(who);
  if (needsFile()) voiceSheet(waiting);
  else say();
}

function say() {
  if (waiting) {
    closeSheet();
    return speak(waiting.queue, waiting.from);
  }
  if (speech.index >= 0) speak(speech.queue, speech.index);
  else speak(SAMPLE);
  voiceSheet();
}

function fileBox() {
  if (!needsFile()) return null;
  if (voice.state === "downloading") {
    return el("div", { class: "box", role: "status" }, el("p", {}, `بننزّل الصوت… ${voice.percent}%`), el("div", { class: "bar-line" }, el("i", { style: `width:${voice.percent}%` })));
  }
  return el(
    "div",
    { class: "box" },
    el("p", {}, voice.state === "failed" ? "الصوت منزلش. اتأكد من النت والمساحة وجرّب تاني." : "الصوت ده محتاج ملف حوالي 34 ميجا. بينزل مرة واحدة، وبعدها بيشتغل من غير نت."),
    el("button", { class: "wide", onclick: () => (downloadVoice(), voiceSheet(waiting)) }, voice.state === "failed" ? "جرّب تاني" : "نزّل الصوت"),
  );
}

export function voiceSheet(lines = null) {
  waiting = lines;
  openSheet(
    "الصوت والسرعة",
    ...[
      app?.speak && el("div", { class: "choice voices" }, Object.entries(VOICES).map(([id, name]) => el("button", { "aria-pressed": String(voice.who === id), onclick: () => pick(id) }, name))),
      fileBox(),
      el("div", { class: `choice speeds${app?.speak ? "" : " voices"}`, role: "group", "aria-label": "سرعة الكلام" }, SPEEDS.map((speed) => el("button", { dir: "ltr", "aria-pressed": String(voice.speed === speed), onclick: () => (setSpeed(speed), voiceSheet(waiting)) }, speedText(speed)))),
      app?.speak && el("p", { class: "note" }, "المذيع والمذيعة أصوات معمولة بالكمبيوتر وبتشتغل على موبايلك، وممكن تغلط في نطق اسم أو كلمة."),
    ].filter(Boolean),
  );
}

/** زرار "اسمع": لو صوت المذيع لسه منزلش بيسأل الأول. */
export function listenTo(queue, from = 0) {
  if (needsFile()) voiceSheet({ queue, from });
  else speak(queue, from);
}

on("voice", ({ state, percent }) => {
  Object.assign(voice, { state, percent });
  if (!isOpen()) return;
  if (state === "ready" && voice.who !== "phone") say();
  else voiceSheet(waiting);
});
