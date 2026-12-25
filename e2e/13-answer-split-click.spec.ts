import { expect } from "@playwright/test";
import {
  test,
  generateUniqueDocTitle,
  createDocumentWithAnswerContent,
  clickFirstDocument,
  rightClickAnswerToEdit,
} from "./utils";

test.describe("回答编辑分栏点击高亮", () => {
  test("点击源码行高亮预览块，点击预览块高亮源码对应行", async ({ window }) => {
    await window.waitForSelector(".document-list", { timeout: 2000 });

    const title = generateUniqueDocTitle("split_click");
    const answerContent = "# 标题\n\n第一段正文\n第二段正文\n\n- 列表一\n- 列表二";
    await createDocumentWithAnswerContent(window, title, answerContent);
    await clickFirstDocument(window);
    await rightClickAnswerToEdit(window);

    const editor = window.locator(".fullscreen-edit-editor .cm-editor");
    const preview = window.getByRole("region", { name: "Markdown 预览", exact: true });
    await expect(editor).toBeVisible({ timeout: 2000 });
    await expect(preview).toBeVisible({ timeout: 2000 });

    // 源码点击第 3 行 → 预览对应段落短暂描边
    const sourceLine = editor.locator(".cm-line").nth(2);
    await expect(sourceLine).toContainText("第一段正文");
    await sourceLine.click();
    const previewParagraph = preview.locator('[data-source-line="3"]');
    await expect(previewParagraph).toHaveClass(/is-preview-located/, { timeout: 2000 });

    // 预览点击段落靠上位置 → 源码第 3 行短暂高亮
    await previewParagraph.click({ position: { x: 10, y: 5 } });
    const locatedLine = window.locator(".fullscreen-edit-editor .cm-line.cm-source-line-located");
    await expect(locatedLine).toBeVisible({ timeout: 2000 });
    await expect(locatedLine).toContainText("第一段正文");

    await window.locator(".btn-cancel").click();
    await window.waitForSelector(".fullscreen-edit-overlay", {
      state: "detached",
      timeout: 2000,
    });
  });
});
