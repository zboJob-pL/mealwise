import { describe, expect, it } from "vitest";
import { findJsonLdRecipe, htmlToText } from "./recipe-extract";

describe("findJsonLdRecipe", () => {
  it("znajduje przepis w @graph", () => {
    const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Recipe","name":"Leczo"}]}</script>`;
    expect(findJsonLdRecipe(html)?.name).toBe("Leczo");
  });
  it("pomija uszkodzony JSON", () => {
    expect(findJsonLdRecipe(`<script type="application/ld+json">{oops</script>`)).toBeNull();
  });
});

describe("htmlToText", () => {
  it("usuwa skrypty i tagi", () => {
    expect(htmlToText("<p>Cebula&nbsp;1 szt.</p><script>x()</script><li>Ryż</li>")).toBe("Cebula 1 szt.\nRyż");
  });
});
