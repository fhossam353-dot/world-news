// بيتحقن في صفحة المقال الأصلية (ArticleView.java). take بتاخد الكلام الإنجليزي القريب من الشاشة، وput بتحط الترجمة مكانه
window.__newsPage ??= (() => {
  const BLOCK = "p,h1,h2,h3,h4,h5,h6,li,blockquote,figcaption,td,th,dt,dd";
  const SKIP = "script,style,noscript,textarea,code,pre,svg,select,[contenteditable=true]";
  const units = new Map();
  let taken = [];

  const count = (text, letters) => text.match(letters)?.length ?? 0;
  const isEnglish = (text) => {
    const latin = count(text, /[a-z]/gi);
    return latin > 1 && latin > count(text, /[\u0600-\u06ff]/g);
  };
  const textOf = (unit) => unit.textContent.replace(/\s+/g, " ").trim();

  // الفقرة كلها مع بعض عشان الجملة تتترجم صح، والروابط والقوايم كل كلمة لوحدها عشان تفضل شغالة
  function unitOf(node) {
    const block = node.parentElement.closest(BLOCK);
    if (!block || block.querySelector(`${BLOCK},img,picture,video,iframe,button,input`)) return node;
    let inner = block;
    while (inner.children.length === 1 && textOf(inner) === textOf(inner.children[0])) inner = inner.children[0];
    return inner.matches("li,td,th") && inner.querySelector("a") ? node : inner;
  }

  function distance(node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (!box.width || !box.height) return Infinity;
    if (box.bottom < 0) return -box.bottom + innerHeight;
    return box.top > innerHeight * 3 ? Infinity : box.top;
  }

  function show(unit, state) {
    if (unit.nodeType === Node.TEXT_NODE) {
      unit.data = unit.data.replace(/\S[\s\S]*\S|\S/, () => state.arabic);
      return;
    }
    unit.replaceChildren(state.arabic);
    state.box.style.direction = "rtl";
    if (getComputedStyle(state.box).textAlign !== "center") state.box.style.textAlign = "right";
  }

  return {
    take(limit = 16) {
      const found = new Map();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!isEnglish(node.data) || !node.parentElement || node.parentElement.closest(SKIP)) continue;
        const unit = unitOf(node);
        const text = textOf(unit);
        if (found.has(unit) || units.get(unit)?.skip === text || !isEnglish(text)) continue;
        const far = distance(unit);
        if (far !== Infinity) found.set(unit, { text, far });
      }
      taken = [...found].sort((a, b) => a[1].far - b[1].far).slice(0, limit);
      return taken.map(([, { text }]) => text.slice(0, 3000));
    },
    put(list) {
      taken.forEach(([unit, { text }], i) => {
        if (!unit.isConnected || textOf(unit) !== text) return;
        if (!list[i]) return units.set(unit, { skip: text });
        const state = {
          arabic: list[i],
          skip: list[i],
          before: unit.nodeType === Node.TEXT_NODE ? unit.data : [...unit.childNodes],
        };
        if (unit.nodeType !== Node.TEXT_NODE) {
          state.box = unit.closest(BLOCK) ?? unit;
          state.style = state.box.style.cssText;
        }
        units.set(unit, state);
        show(unit, state);
      });
      taken = [];
    },
    original() {
      for (const [unit, state] of units) {
        if (!state.arabic) continue;
        if (unit.nodeType === Node.TEXT_NODE) unit.data = state.before;
        else {
          unit.replaceChildren(...state.before);
          state.box.style.cssText = state.style;
        }
      }
    },
    arabic() {
      for (const [unit, state] of units) if (state.arabic) show(unit, state);
    },
  };
})();
