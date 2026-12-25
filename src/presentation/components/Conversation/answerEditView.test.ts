import { describe, it, expect } from "vitest";
import {
  isAnswerEditView,
  resolveAnswerEditView,
  mapScrollTop,
  findPreviewBlockForLine,
  lineFromBlockClick,
} from "./answerEditView";

describe("answerEditView", () => {
  it("should recognize valid view values", () => {
    expect(isAnswerEditView("source")).toBe(true);
    expect(isAnswerEditView("split")).toBe(true);
    expect(isAnswerEditView("preview")).toBe(true);
    expect(isAnswerEditView("other")).toBe(false);
    expect(isAnswerEditView(null)).toBe(false);
  });

  it("should fall back to source when split is unavailable", () => {
    expect(resolveAnswerEditView("split", false)).toBe("source");
    expect(resolveAnswerEditView("split", true)).toBe("split");
    expect(resolveAnswerEditView("preview", false)).toBe("preview");
    expect(resolveAnswerEditView("source", false)).toBe("source");
  });

  it("should map scroll position by ratio and clamp out-of-range values", () => {
    expect(mapScrollTop(0, 100, 200)).toBe(0);
    expect(mapScrollTop(50, 100, 200)).toBe(100);
    expect(mapScrollTop(150, 100, 200)).toBe(200);
    expect(mapScrollTop(10, 0, 200)).toBe(0);
    expect(mapScrollTop(10, 100, 0)).toBe(0);
  });

  it("should find preview block for source line", () => {
    const spans = [
      { startLine: 1, endLine: 1 },
      { startLine: 3, endLine: 4 },
      { startLine: 6, endLine: 7 },
    ];
    expect(findPreviewBlockForLine([], 1)).toBe(-1);
    expect(findPreviewBlockForLine(spans, 1)).toBe(0);
    expect(findPreviewBlockForLine(spans, 2)).toBe(1);
    expect(findPreviewBlockForLine(spans, 4)).toBe(1);
    expect(findPreviewBlockForLine(spans, 5)).toBe(2);
    expect(findPreviewBlockForLine(spans, 99)).toBe(2);
  });

  it("should map click position inside a block to source line", () => {
    expect(lineFromBlockClick(3, 4, 100, 40, 105)).toBe(3);
    expect(lineFromBlockClick(3, 4, 100, 40, 125)).toBe(4);
    expect(lineFromBlockClick(3, 3, 100, 40, 120)).toBe(3);
    expect(lineFromBlockClick(3, 4, 100, 0, 120)).toBe(3);
    expect(lineFromBlockClick(3, 4, 100, 40, 50)).toBe(3);
    expect(lineFromBlockClick(3, 4, 100, 40, 200)).toBe(4);
  });
});
