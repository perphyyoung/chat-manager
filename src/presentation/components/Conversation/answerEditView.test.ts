import { describe, it, expect } from "vitest";
import { isAnswerEditView, resolveAnswerEditView, mapScrollTop } from "./answerEditView";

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
});
