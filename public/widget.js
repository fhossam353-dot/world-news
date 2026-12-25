// اللي الويدجت بتاع الشاشة الرئيسية محتاجه بس، وNewsWidget.java بيرسمه
export const widgetData = (items, titleOf, categories) => ({
  at: Date.now(),
  items: items.slice(0, 5).map((n) => ({
    title: titleOf(n),
    from: n.place ? `${n.place.name}، ${n.sourceName}` : n.sourceName,
    color: categories[n.cat].bright,
    hash: `story=${encodeURIComponent(n.url)}`,
  })),
});
