import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import QuestionBubble from "./QuestionBubble.vue";

const { updateQuestionTextMock } = vi.hoisted(() => ({
  updateQuestionTextMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../stores/document", () => ({
  useDocumentStore: () => ({
    updateQuestionText: updateQuestionTextMock,
  }),
}));

function createWrapper(showToast = vi.fn()) {
  return mount(QuestionBubble, {
    props: {
      text: "测试问题",
      questionId: "q-1",
    },
    global: {
      provide: {
        showToast,
      },
    },
    attachTo: document.body,
  });
}

function openContextMenu(wrapper: ReturnType<typeof createWrapper>) {
  const content = wrapper.find(".question-bubble__content");
  content.element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 100,
      clientY: 100,
    }),
  );
}

describe("QuestionBubble", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    updateQuestionTextMock.mockClear();
  });

  it("should render question text", () => {
    const wrapper = createWrapper();
    expect(wrapper.text()).toContain("测试问题");
  });

  it("should show context menu on right click", async () => {
    const wrapper = createWrapper();
    openContextMenu(wrapper);
    await nextTick();

    const items = document.querySelectorAll(".context-menu-item");
    expect(items.length).toBe(4);
    expect(items[0]?.textContent?.trim()).toBe("复制");
    expect(items[1]?.textContent?.trim()).toBe("编辑");
    expect(items[2]?.textContent?.trim()).toBe("在问题列表中显示");
    expect(items[3]?.textContent?.trim()).toBe("在文档列表中显示");
  });

  it("should emit showInList when '在问题列表中显示' clicked", async () => {
    const wrapper = createWrapper();
    openContextMenu(wrapper);
    await nextTick();

    const item = document.querySelectorAll(".context-menu-item")[2] as HTMLElement;
    await item.click();

    expect(wrapper.emitted("showInList")).toHaveLength(1);
    expect(wrapper.emitted("showInList")![0]).toEqual(["q-1"]);
  });

  it("should emit showInDocumentList when '在文档列表中显示' clicked", async () => {
    const wrapper = createWrapper();
    openContextMenu(wrapper);
    await nextTick();

    const item = document.querySelectorAll(".context-menu-item")[3] as HTMLElement;
    await item.click();

    expect(wrapper.emitted("showInDocumentList")).toHaveLength(1);
    expect(wrapper.emitted("showInDocumentList")![0]).toEqual(["q-1"]);
  });

  it("should copy question text from hover action", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const showToast = vi.fn();
    const wrapper = createWrapper(showToast);

    await wrapper.find('[aria-label="复制问题"]').trigger("click");
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith("测试问题");
    expect(showToast).toHaveBeenCalledWith("问题已复制");
  });

  it("should open edit dialog from hover action and save new text", async () => {
    const wrapper = createWrapper();

    await wrapper.find('[aria-label="编辑问题"]').trigger("click");
    await nextTick();
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);

    await wrapper.find(".dialog-input").setValue("新的问题");
    await wrapper.find(".btn-primary").trigger("click");
    await flushPromises();

    expect(updateQuestionTextMock).toHaveBeenCalledWith("q-1", "新的问题");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
  });

  it("should keep edit dialog open and toast when text is empty", async () => {
    const showToast = vi.fn();
    const wrapper = createWrapper(showToast);

    await wrapper.find('[aria-label="编辑问题"]').trigger("click");
    await nextTick();
    await wrapper.find(".dialog-input").setValue("   ");
    await wrapper.find(".dialog-input").trigger("keyup.enter");
    await flushPromises();

    expect(updateQuestionTextMock).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith("问题不能为空");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);
  });
});
