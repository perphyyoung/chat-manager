import { expect } from "@playwright/test";
import {
  test,
  generateUniqueDocTitle,
  createDocumentWithAnswer,
  clickFirstDocument,
  rightClickAnswerToEdit,
} from "./utils";

test.describe("回答编辑三种视图", () => {
  test("默认分栏，可切换源码/分栏/预览且预览实时同步", async ({ window }) => {
    await window.waitForSelector(".document-list", { timeout: 2000 });

    const title = generateUniqueDocTitle("edit_views");
    await createDocumentWithAnswer(window, title);
    await clickFirstDocument(window);
    await rightClickAnswerToEdit(window);

    const editor = window.locator(".fullscreen-edit-editor .cm-editor");
    const preview = window.getByRole("region", { name: "Markdown 预览", exact: true });
    const viewGroup = window.getByRole("group", { name: "编辑视图", exact: true });
    const sourceBtn = viewGroup.getByRole("button", { name: "源码", exact: true });
    const splitBtn = viewGroup.getByRole("button", { name: "分栏", exact: true });
    const previewBtn = viewGroup.getByRole("button", { name: "预览", exact: true });

    // 默认分栏：编辑器与预览同时显示
    await expect(splitBtn).toHaveAttribute("aria-pressed", "true");
    await expect(editor).toBeVisible({ timeout: 2000 });
    await expect(preview).toBeVisible({ timeout: 2000 });
    await expect(preview).toContainText("e2e初始回答内容");

    // 源码视图：只显示编辑器，可正常输入
    await sourceBtn.click();
    await expect(sourceBtn).toHaveAttribute("aria-pressed", "true");
    await expect(editor).toBeVisible({ timeout: 2000 });
    await expect(preview).toBeHidden();
    await editor.click();
    await window.keyboard.press("Control+a");
    await window.keyboard.type("视图切换测试内容");

    // 预览视图：只显示预览且为最新草稿
    await previewBtn.click();
    await expect(previewBtn).toHaveAttribute("aria-pressed", "true");
    await expect(preview).toBeVisible({ timeout: 2000 });
    await expect(editor).toBeHidden();
    await expect(preview).toContainText("视图切换测试内容");

    // 回到分栏：编辑器内容保留，预览随输入实时更新
    await splitBtn.click();
    await expect(editor).toBeVisible({ timeout: 2000 });
    await expect(preview).toBeVisible({ timeout: 2000 });
    await editor.click();
    await window.keyboard.press("Control+a");
    await window.keyboard.type("视图切换测试内容_追加");
    await expect(preview).toContainText("视图切换测试内容_追加", { timeout: 2000 });

    // 记住上次视图选择（切到预览后取消再打开仍是预览）
    await previewBtn.click();
    await window.locator(".btn-cancel").click();
    await window.waitForSelector(".fullscreen-edit-overlay", {
      state: "detached",
      timeout: 2000,
    });
    await rightClickAnswerToEdit(window);
    await expect(previewBtn).toHaveAttribute("aria-pressed", "true");
    await expect(preview).toBeVisible({ timeout: 2000 });

    await window.locator(".btn-cancel").click();
    await window.waitForSelector(".fullscreen-edit-overlay", {
      state: "detached",
      timeout: 2000,
    });
  });
});
