import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRss, filterNews, getNews } from "../lib/news.js";

const XML = `<rss><channel>
<item><title><![CDATA[هدنة جديدة &amp; مفاوضات]]></title><description>وقف إطلاق النار</description><link>https://example.com/1</link><pubDate>Fri, 25 Dec 2026 08:00:00 GMT</pubDate></item>
<item><title>ارتفاع أسعار الذهب</title><description>&lt;p&gt;في الأسواق&lt;/p&gt;</description><link>https://example.com/2</link></item>
<item><title>رابط مش آمن</title><link>javascript:alert(1)</link></item>
</channel></rss>`;

test("parses items, decodes text and drops unsafe links", () => {
  const items = parseRss(XML, "تجربة");
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "هدنة جديدة & مفاوضات");
  assert.equal(items[1].summary, "في الأسواق");
});

test("filters by category and query", () => {
  const items = parseRss(XML, "تجربة");
  assert.equal(filterNews(items, "economy").length, 1);
  assert.equal(filterNews(items, "war", "الذهب").length, 0);
});

test("keeps working when one feed fails", async () => {
  let calls = 0;
  const fake = async () => {
    if (calls++ === 0) return { ok: true, text: async () => XML };
    throw new Error("down");
  };
  const { items, failed } = await getNews({}, fake);
  assert.equal(items.length, 2);
  assert.equal(failed.length, 1);
});
