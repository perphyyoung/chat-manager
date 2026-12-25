import { expect } from "@playwright/test";
import {
  test,
  generateUniqueDocTitle,
  createDocumentWithAnswer,
  clickFirstDocument,
} from "./utils";

test.describe("气泡悬停入口", () => {
  test("悬停入口可编辑问题与回答", async ({ window }) => {
    await window.waitForSelector(".document-list", { timeout: 2000 });

    const title = generateUniqueDocTitle("hover_actions");
    await createDocumentWithAnswer(window, title);
    await clickFirstDocument(window);

    // 问题：悬停气泡后先停在三个点上展开，再点击编辑打开共享编辑对话框
    const questionBubble = window.locator(".question-bubble__content").first();
    await questionBubble.hover();
    await questionBubble.getByRole("group", { name: "问题操作", exact: true }).hover();
    await questionBubble.getByRole("button", { name: "编辑问题", exact: true }).click();

    const dialog = window.getByRole("dialog", { name: "编辑问题", exact: true });
    await expect(dialog).toBeVisible({ timeout: 2000 });
    await dialog.getByPlaceholder("请输入问题", { exact: true }).fill("e2e测试问题_已编辑");
    await dialog.getByRole("button", { name: "保存", exact: true }).click();
    await expect(window.locator(".question-bubble__content").first()).toContainText(
      "e2e测试问题_已编辑",
      { timeout: 2000 },
    );

    // 回答：悬停气泡后在三个点上展开，点击编辑进入全屏编辑器
    const answerBubble = window.locator(".answer-bubble__content").first();
    await answerBubble.hover();
    await answerBubble.getByRole("group", { name: "回答操作", exact: true }).hover();
    await answerBubble.getByRole("button", { name: "编辑回答", exact: true }).click();

    const editor = window.locator(".fullscreen-edit-editor .cm-editor");
    await expect(editor).toBeVisible({ timeout: 2000 });
    await window.locator(".btn-cancel").click();
    await window.waitForSelector(".fullscreen-edit-overlay", {
      state: "detached",
      timeout: 2000,
    });
  });
});
