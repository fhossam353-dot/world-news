export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ICONS = {
  news: "M4 5h12v14H6a2 2 0 0 1-2-2zM16 9h4v8a2 2 0 0 1-2 2h-2M7.500 9h5M7.500 12.500h5M7.500 16h3",
  map: "M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17M3.500 12h17M12 3.500c2.600 2.600 3.600 5.400 3.600 8.500s-1 5.900-3.600 8.500c-2.600-2.600-3.600-5.400-3.600-8.500s1-5.900 3.600-8.500z",
  brief: "M5 17.500h14M7.500 17.500a4.500 4.500 0 0 1 9 0M12 6v3M5.600 9.600l1.900 1.900M18.400 9.600l-1.900 1.900M3 21h18",
  more: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4M8 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
  search: "M11 4.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M16 16l4.500 4.500",
  refresh: "M20 11a8 8 0 1 0-2.300 6.300M20 4v7h-7",
  leave: "M5 12h14M13 6l6 6l-6 6",
  next: "M19 12H5M11 6l-6 6l6 6",
  save: "M7 4h10v16l-5-4l-5 4z",
  share: "M12 15V4M8 8l4-4l4 4M5 13v6h14v-6",
  image: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M4 16l5-5l4 4l3-3l4 4M15 8.500v.010",
  listen: "M4 10v4h3.500L12 18V6L7.500 10zM15.500 9.500a3.500 3.500 0 0 1 0 5M18 7a7 7 0 0 1 0 10",
  stop: "M7 7h10v10H7z",
  pin: "M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11zM12 7.700a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600",
  bell: "M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4",
  sun: "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400",
  moon: "M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z",
  heart: "M12 20S4 15 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15 12 20 12 20z",
  data: "M4 18V9M10 18V5M16 18v-7M4 21h17",
  source: "M4 6h16M4 12h16M4 18h9",
  size: "M4 18L9 6l5 12M5.700 14h6.600M15 18l3-7l3 7M16 16h4",
  talk: "M4 6h9M8.500 4v2M11 6c0 4-3 7-7 8M6 9c1 2 3 4 6 5M12 20l4-9l4 9M13.500 17h5",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  topic: "M4 9h16M4 15h16M10 4L8 20M16 4l-2 16",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
};

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/* ورقة بتطلع من تحت: شكل القراءة، والمشاركة */
export function openSheet(title, ...content) {
  const close = el("button", { class: "round", "aria-label": "اقفل", onclick: closeSheet }, icon("close"));
  $("#sheet section").replaceChildren(el("div", { class: "bar" }, el("h2", {}, title), close), ...content);
  if (!$("#sheet").hidden) return;
  $("#sheet").hidden = false;
  close.focus({ preventScroll: true });
}

export function closeSheet() {
  $("#sheet").hidden = true;
}
