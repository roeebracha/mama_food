import { describe, expect, it } from "vitest";

import { decodeEntities, MAX_HTML_CHARS, textFromHtml } from "./page-text";

describe("textFromHtml", () => {
  it("keeps the readable text and drops script and style blocks whole", () => {
    const html = [
      "<html><head><style>.a{color:red}</style>",
      "<script>window.x = 'אל תשלחו אותי למודל'</script></head>",
      "<body><h1>שקשוקה</h1><p>4 ביצים</p><ul><li>מלח</li></ul>",
      "<noscript>הפעילו JavaScript</noscript></body></html>",
    ].join("");
    const text = textFromHtml(html, 500);
    expect(text).toContain("שקשוקה");
    expect(text).toContain("4 ביצים");
    expect(text).toContain("מלח");
    expect(text).not.toContain("color:red");
    expect(text).not.toContain("window.x");
    expect(text).not.toContain("הפעילו JavaScript");
  });

  it("puts a line break where the markup had one", () => {
    expect(textFromHtml("<p>שורה</p><p>שנייה</p>", 100)).toBe("שורה\nשנייה");
    expect(textFromHtml("אחת<br>שתיים", 100)).toBe("אחת\nשתיים");
  });

  it("truncates at the cap, because a page decides nothing about our prompt", () => {
    expect(textFromHtml(`<p>${"א".repeat(50)}</p>`, 10)).toHaveLength(10);
  });
});

describe("decodeEntities", () => {
  it("decodes the entities a recipe page actually uses", () => {
    expect(decodeEntities("&frac12; &nbsp;כוס &amp; עוד")).toBe("½  כוס & עוד");
    expect(decodeEntities("&#1513;&#x5DC;&#x5D5;&#x5DD;")).toBe("שלום");
  });

  it("leaves something that is not an entity alone", () => {
    expect(decodeEntities("5 &gt; 3 &notareal; ok")).toBe("5 > 3 &notareal; ok");
  });
});

describe("textFromHtml on hostile markup", () => {
  // Each of these took minutes with the regular expressions this replaced
  // (quadratic: every opening rescanned the rest of the page). A page may be
  // up to 4 MB, so the inputs are sized to that.
  const FOUR_MB = 4 * 1024 * 1024;

  function seconds(run: () => unknown): number {
    const started = performance.now();
    run();
    return (performance.now() - started) / 1000;
  }

  it("reads a page of unclosed script openers in linear time", () => {
    const html = "<script>".repeat(FOUR_MB / 8) + "<p>שקשוקה</p>";
    let text = "";
    expect(seconds(() => (text = textFromHtml(html, 500)))).toBeLessThan(3);
    expect(text).toBeTypeOf("string");
  });

  it("reads a page of unclosed comments in linear time", () => {
    const html = "<!--".repeat(FOUR_MB / 4) + "<p>שקשוקה</p>";
    expect(seconds(() => textFromHtml(html, 500))).toBeLessThan(3);
  });

  // A comment opener followed by a ">" but no "-->". The older test used
  // "<!--" alone, which stops at the first opener because no ">" follows it,
  // and missed this: each opener searched the rest of the page for "-->".
  it.each([
    ["<!--a>"],
    ["<!--x>"],
    ["<!--a->"],
    ["<!-- -- >"],
    ["<!-->"],
    ["text <!--a> "],
    ["<script><!--a>"],
  ])("reads a page of %j, comment openers that never close, in linear time", (unit) => {
    const html = unit.repeat(Math.floor(FOUR_MB / unit.length));
    let text = "";
    expect(seconds(() => (text = textFromHtml(html, 500)))).toBeLessThan(3);
    expect(text).toBeTypeOf("string");
  });

  it("reads an unclosed comment as a tag and still drops comments that close", () => {
    expect(textFromHtml("א<!-- פתוח >ב", 100)).toBe("א ב");
    expect(textFromHtml("א<!-- נסתר -->ב<!-- גם נסתר -->ג", 100)).toBe("א ב ג");
  });

  it("reads a page of '<' with no '>' in linear time", () => {
    const html = "<a ".repeat(FOUR_MB / 3);
    expect(seconds(() => textFromHtml(html, 500))).toBeLessThan(3);
  });

  it("reads a page of tags that never close the block they open in linear time", () => {
    const html = "<style><script><svg><iframe>".repeat(FOUR_MB / 28) + "טקסט";
    expect(seconds(() => textFromHtml(html, 500))).toBeLessThan(3);
  });

  it("reads a page of many small closed blocks in linear time", () => {
    const html = "<script>x</script>".repeat(FOUR_MB / 18) + "<p>אחרון</p>";
    let text = "";
    expect(seconds(() => (text = textFromHtml(html, 500)))).toBeLessThan(3);
    expect(text).toContain("אחרון");
  });

  it("does not read past the hard cap on what one page may feed it", () => {
    const html = "<p>ראשון</p>" + " ".repeat(MAX_HTML_CHARS) + "<p>אחרי המגבלה</p>";
    const text = textFromHtml(html, 500);
    expect(text).toContain("ראשון");
    expect(text).not.toContain("אחרי המגבלה");
  });
});

describe("textFromHtml, the markup it has always handled", () => {
  it("drops a block whatever the case of its tags", () => {
    expect(textFromHtml("א<SCRIPT type=x>bad()</Script>ב", 100)).toBe("א ב");
  });

  it("drops comments, including one that closes late", () => {
    expect(textFromHtml("א<!-- <p>נסתר</p> -->ב", 100)).toBe("א ב");
  });

  it("leaves an unclosed script opener as a tag and keeps the text after it", () => {
    expect(textFromHtml("<script>עדיין טקסט", 100)).toBe("עדיין טקסט");
  });

  it("keeps a '<' that has no '>' after it", () => {
    expect(textFromHtml("3 < 5", 100)).toBe("3 < 5");
  });

  it("breaks lines at headings, cells and sections", () => {
    expect(textFromHtml("<h2>כותרת</h2>טקסט</td>תא</section>חלק", 100)).toBe(
      "כותרת\nטקסט\nתא\nחלק",
    );
  });
});
