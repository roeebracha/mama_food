import { describe, expect, it } from "vitest";

import { decodeEntities, textFromHtml } from "./page-text";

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
