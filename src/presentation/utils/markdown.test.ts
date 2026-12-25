import { describe, it, expect } from "vitest";
import { parseMarkdown } from "./markdown";

describe("parseMarkdown source lines", () => {
  it("should annotate top-level blocks with 1-based line ranges", () => {
    const content = "# 标题\n\n第一段\n第二行\n\n- 项目一\n- 项目二\n";
    const { html } = parseMarkdown(content, { sourceLinked: true });

    expect(html).toContain('<h1 data-source-line="1" data-source-end-line="1">');
    expect(html).toContain('<p data-source-line="3" data-source-end-line="4">');
    expect(html).toContain('<ul data-source-line="6" data-source-end-line="7">');
  });

  it("should annotate fenced code blocks", () => {
    const content = "```js\nconst a = 1;\n```\n";
    const { html } = parseMarkdown(content, { sourceLinked: true });

    expect(html).toMatch(/^<pre[^>]*data-source-line="1" data-source-end-line="3"/);
  });

  it("should offset line numbers after frontmatter", () => {
    const content = "---\ntags: [a]\n---\n# 标题\n\n正文\n";
    const { html, frontmatter } = parseMarkdown(content, { sourceLinked: true });

    expect(frontmatter).toEqual({ tags: ["a"] });
    expect(html).toContain('<h1 data-source-line="4" data-source-end-line="4">');
    expect(html).toContain('<p data-source-line="6" data-source-end-line="6">');
  });

  it("should not add source line attributes by default", () => {
    const { html } = parseMarkdown("# 标题\n");
    expect(html).not.toContain("data-source-line");
  });
});
