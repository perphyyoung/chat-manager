<script setup lang="ts">
import { ref, watch, nextTick, inject, computed, onBeforeUnmount } from "vue";
import { useCodeMirror } from "./useCodeMirror";
import MarkdownRenderer from "./MarkdownRenderer.vue";
import {
  ANSWER_EDIT_VIEW_STORAGE_KEY,
  ANSWER_SPLIT_MIN_WIDTH,
  findPreviewBlockForLine,
  isAnswerEditView,
  lineFromBlockClick,
  mapScrollTop,
  resolveAnswerEditView,
  type AnswerEditView,
  type SourceLineSpan,
} from "./answerEditView";

const showToast = inject("showToast") as (message: string) => void;

interface Props {
  content: string;
  modelValue: boolean;
}

interface Emits {
  (e: "update:modelValue", value: boolean): void;
  (e: "save", content: string): void;
  (e: "contextmenu", event: MouseEvent): void;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

function loadViewPreference(): AnswerEditView {
  try {
    const stored = localStorage.getItem(ANSWER_EDIT_VIEW_STORAGE_KEY);
    if (isAnswerEditView(stored)) return stored;
  } catch (error) {
    console.error("[AnswerEditor] 读取编辑视图偏好失败:", String(error));
  }
  return "split";
}

const {
  editorContainer,
  editorView,
  showLineNumbers,
  wordWrap,
  initCodeMirror,
  destroyCodeMirror,
  toggleLineNumbers,
  toggleWordWrap,
  getContent,
  setContent,
  undo,
  redo,
  highlightLine,
  clearLineHighlight,
} = useCodeMirror({
  initialContent: props.content,
  showLineNumbers: true,
  wordWrap: true, // 长文本换行默认启用，右键菜单仍可切换
  onContentChange: (content) => {
    // 内容变化时同步置空状态（禁用保存按钮）与预览草稿
    isContentEmpty.value = !content.trim();
    draftContent.value = content;
  },
  onLineClick: (line) => locatePreviewLine(line),
});
// 回答内容是否为空：空时禁用保存按钮，阻止保存空内容
const isContentEmpty = ref(!props.content.trim());

// —— 编辑视图（源码 / 分栏 / 预览） ——
// 分栏与预览使用最新草稿；源码态不渲染预览，避免无谓的解析与高亮
const viewPreference = ref<AnswerEditView>(loadViewPreference());
const splitAvailable = ref(true);
const editView = computed<AnswerEditView>(() =>
  resolveAnswerEditView(viewPreference.value, splitAvailable.value),
);

const draftContent = ref(props.content);
const previewContent = ref(props.content);
const previewScrollRef = ref<HTMLElement | null>(null);
const containerRef = ref<HTMLElement | null>(null);

// 预览防抖：避免每次按键都全量解析 Markdown 与 Shiki 高亮
const PREVIEW_DEBOUNCE_MS = 150;
let previewTimer: ReturnType<typeof setTimeout> | undefined;

async function flushPreview(): Promise<void> {
  const previewEl = previewScrollRef.value;
  const scrollTop = previewEl?.scrollTop ?? 0;
  previewContent.value = draftContent.value;
  await nextTick();
  // 预览重渲染后保持原滚动位置，避免编辑时预览跳动
  if (previewScrollRef.value) {
    previewScrollRef.value.scrollTop = scrollTop;
  }
}

watch(draftContent, () => {
  if (editView.value === "source") return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    void flushPreview();
  }, PREVIEW_DEBOUNCE_MS);
});

function setEditView(view: AnswerEditView) {
  if (view === "split" && !splitAvailable.value) return;
  viewPreference.value = view;
  try {
    localStorage.setItem(ANSWER_EDIT_VIEW_STORAGE_KEY, view);
  } catch (error) {
    console.error("[AnswerEditor] 保存编辑视图偏好失败:", String(error));
  }
}

// —— 分栏滚动同步：按滚动比例双向映射；程序化写入用计数抑制回写（含点击定位滚动） ——
let sourceScrollEl: HTMLElement | null = null;
let suppressSourceScroll = 0;
let suppressPreviewScroll = 0;

function holdScrollSync(pane: "source" | "preview"): () => void {
  if (pane === "source") suppressSourceScroll += 1;
  else suppressPreviewScroll += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (pane === "source") suppressSourceScroll = Math.max(0, suppressSourceScroll - 1);
    else suppressPreviewScroll = Math.max(0, suppressPreviewScroll - 1);
  };
}

// 瞬时程序化滚动：两帧后再释放抑制（滚动事件在帧内派发，早于 rAF 回调）
function markProgrammaticScroll(pane: "source" | "preview"): void {
  const release = holdScrollSync(pane);
  requestAnimationFrame(() => requestAnimationFrame(release));
}

function onSourceScroll() {
  if (suppressSourceScroll > 0 || editView.value !== "split") return;
  const previewEl = previewScrollRef.value;
  if (!sourceScrollEl || !previewEl) return;
  const sourceMax = sourceScrollEl.scrollHeight - sourceScrollEl.clientHeight;
  const previewMax = previewEl.scrollHeight - previewEl.clientHeight;
  if (sourceMax <= 0 || previewMax <= 0) return;
  const target = mapScrollTop(sourceScrollEl.scrollTop, sourceMax, previewMax);
  if (Math.abs(previewEl.scrollTop - target) < 1) return;
  markProgrammaticScroll("preview");
  previewEl.scrollTop = target;
}

function onPreviewScroll() {
  if (suppressPreviewScroll > 0 || editView.value !== "split") return;
  const previewEl = previewScrollRef.value;
  if (!previewEl || !sourceScrollEl) return;
  const sourceMax = sourceScrollEl.scrollHeight - sourceScrollEl.clientHeight;
  const previewMax = previewEl.scrollHeight - previewEl.clientHeight;
  if (sourceMax <= 0 || previewMax <= 0) return;
  const target = mapScrollTop(previewEl.scrollTop, previewMax, sourceMax);
  if (Math.abs(sourceScrollEl.scrollTop - target) < 1) return;
  markProgrammaticScroll("source");
  sourceScrollEl.scrollTop = target;
}

function bindSourceScroll() {
  unbindSourceScroll();
  sourceScrollEl = editorView.value?.scrollDOM ?? null;
  sourceScrollEl?.addEventListener("scroll", onSourceScroll, { passive: true });
}

function unbindSourceScroll() {
  sourceScrollEl?.removeEventListener("scroll", onSourceScroll);
  sourceScrollEl = null;
}

// —— 分栏双向点击高亮（仅分栏生效；到行级，不改选区、不抢焦点） ——
const LOCATE_FLASH_MS = 1200;
const PREVIEW_LOCATED_CLASS = "is-preview-located";
let previewLocateSeq = 0;
let previewLocatedTimer: ReturnType<typeof setTimeout> | undefined;
let locatedPreviewBlock: HTMLElement | null = null;
let sourceLineLocatedTimer: ReturnType<typeof setTimeout> | undefined;

function previewLeafBlocks(previewEl: HTMLElement): HTMLElement[] {
  return Array.from(previewEl.querySelectorAll<HTMLElement>("[data-source-line]")).filter((el) => {
    if (el.querySelector("[data-source-line]")) return false;
    const start = Number(el.dataset.sourceLine);
    return Number.isInteger(start) && start >= 1;
  });
}

function clearPreviewLocated(): void {
  if (previewLocatedTimer) clearTimeout(previewLocatedTimer);
  previewLocatedTimer = undefined;
  locatedPreviewBlock?.classList.remove(PREVIEW_LOCATED_CLASS);
  locatedPreviewBlock = null;
}

function flashPreviewBlock(block: HTMLElement): void {
  locatedPreviewBlock?.classList.remove(PREVIEW_LOCATED_CLASS);
  locatedPreviewBlock = block;
  block.classList.add(PREVIEW_LOCATED_CLASS);
  clearTimeout(previewLocatedTimer);
  previewLocatedTimer = setTimeout(() => {
    block.classList.remove(PREVIEW_LOCATED_CLASS);
    if (locatedPreviewBlock === block) locatedPreviewBlock = null;
    previewLocatedTimer = undefined;
  }, LOCATE_FLASH_MS);
}

// 源码点击任意行 → 预览对应块短暂描边并滚动到可见（不联动反向滚动）
function locatePreviewLine(line: number): void {
  if (editView.value !== "split") return;
  const previewEl = previewScrollRef.value;
  if (!previewEl) return;
  const blocks = previewLeafBlocks(previewEl);
  const spans: SourceLineSpan[] = blocks.map((el) => {
    const startLine = Number(el.dataset.sourceLine);
    const rawEndLine = Number(el.dataset.sourceEndLine ?? el.dataset.sourceLine);
    return {
      startLine,
      endLine: Number.isInteger(rawEndLine) && rawEndLine >= startLine ? rawEndLine : startLine,
    };
  });
  const index = findPreviewBlockForLine(spans, line);
  if (index < 0) return;
  const block = blocks[index]!;
  const seq = ++previewLocateSeq;
  const previewRect = previewEl.getBoundingClientRect();
  const blockRect = block.getBoundingClientRect();
  const inView = blockRect.top >= previewRect.top && blockRect.bottom <= previewRect.bottom;
  if (!inView) {
    const top = previewEl.scrollTop + blockRect.top - previewRect.top - previewEl.clientHeight / 3;
    markProgrammaticScroll("preview");
    previewEl.scrollTop = Math.max(0, top);
  }
  // 快速连点时丢弃被中断的过期回调
  if (seq !== previewLocateSeq) return;
  flashPreviewBlock(block);
}

function clearSourceLineLocated(): void {
  if (sourceLineLocatedTimer) clearTimeout(sourceLineLocatedTimer);
  sourceLineLocatedTimer = undefined;
}

// 预览点击任意块 → 源码对应行短暂高亮并滚动到可见（不改选区、不抢焦点、不联动预览）
function locateSourceLine(line: number): void {
  if (editView.value !== "split") return;
  const view = editorView.value;
  const scrollEl = sourceScrollEl;
  if (!view || !scrollEl) return;
  const safeLine = Math.min(Math.max(1, line), view.state.doc.lines);
  const lineInfo = view.state.doc.line(safeLine);
  clearSourceLineLocated();
  highlightLine(safeLine);
  const block = view.lineBlockAt(lineInfo.from);
  const viewTop = scrollEl.scrollTop;
  const viewBottom = viewTop + scrollEl.clientHeight;
  if (block.top < viewTop || block.top + block.height > viewBottom) {
    markProgrammaticScroll("source");
    scrollEl.scrollTop = Math.max(0, block.top - scrollEl.clientHeight / 3);
  }
  sourceLineLocatedTimer = setTimeout(() => {
    clearLineHighlight();
    sourceLineLocatedTimer = undefined;
  }, LOCATE_FLASH_MS);
}

function onPreviewClick(event: MouseEvent): void {
  if (editView.value !== "split") return;
  const target = event.target as HTMLElement | null;
  if (!target) return;
  // 双击选词/三击、拖选文本时不触发定位；链接/按钮等交互元素各自处理
  if (event.detail > 1 || window.getSelection()?.toString()) return;
  if (target.closest("button, a, input, label")) return;
  const block = target.closest<HTMLElement>("[data-source-line]");
  if (!block) return;
  const startLine = Number(block.dataset.sourceLine);
  const rawEndLine = Number(block.dataset.sourceEndLine ?? block.dataset.sourceLine);
  if (!Number.isInteger(startLine) || startLine < 1) return;
  const endLine = Number.isInteger(rawEndLine) && rawEndLine >= startLine ? rawEndLine : startLine;
  const rect = block.getBoundingClientRect();
  const line = lineFromBlockClick(startLine, endLine, rect.top, rect.height, event.clientY);
  locateSourceLine(line);
}

// 切换视图：进入分栏/预览立即刷新预览；从隐藏切回时重新测量 CodeMirror 尺寸
watch(editView, async (view) => {
  clearTimeout(previewTimer);
  clearPreviewLocated();
  clearSourceLineLocated();
  clearLineHighlight();
  if (view !== "source") {
    previewContent.value = draftContent.value;
  }
  await nextTick();
  if (view === "source" || view === "split") {
    editorView.value?.requestMeasure();
  }
  if (view === "split") {
    // 刚进入分栏时按源码滚动位置对齐预览
    const previewEl = previewScrollRef.value;
    if (previewEl && sourceScrollEl) {
      const sourceMax = sourceScrollEl.scrollHeight - sourceScrollEl.clientHeight;
      const previewMax = previewEl.scrollHeight - previewEl.clientHeight;
      if (sourceMax > 0 && previewMax > 0) {
        markProgrammaticScroll("preview");
        previewEl.scrollTop = mapScrollTop(sourceScrollEl.scrollTop, sourceMax, previewMax);
      }
    }
  }
});

// 按容器宽度决定分栏是否可用（与 paim note 相同阈值）
let containerResizeObserver: ResizeObserver | null = null;
watch(containerRef, (el) => {
  containerResizeObserver?.disconnect();
  containerResizeObserver = null;
  if (!el) return;
  const update = (width: number) => {
    splitAvailable.value = width >= ANSWER_SPLIT_MIN_WIDTH;
  };
  update(el.getBoundingClientRect().width);
  if (typeof ResizeObserver !== "undefined") {
    containerResizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    containerResizeObserver.observe(el);
  }
});

onBeforeUnmount(() => {
  containerResizeObserver?.disconnect();
  containerResizeObserver = null;
  clearTimeout(previewTimer);
  clearPreviewLocated();
  clearSourceLineLocated();
  unbindSourceScroll();
});

// 监听编辑器打开状态和 content 变化
watch(
  () => [props.modelValue, props.content],
  ([newModelValue, newContent]) => {
    if (newModelValue) {
      draftContent.value = newContent as string;
      previewContent.value = newContent as string;
      suppressSourceScroll = 0;
      suppressPreviewScroll = 0;
      nextTick(() => {
        // 每次打开编辑器时重新初始化，使用最新的 content
        destroyCodeMirror();
        initCodeMirror(newContent as string);
        bindSourceScroll();
      });
    } else {
      clearTimeout(previewTimer);
      clearPreviewLocated();
      clearSourceLineLocated();
      suppressSourceScroll = 0;
      suppressPreviewScroll = 0;
      unbindSourceScroll();
      destroyCodeMirror();
    }
  },
);

const handleSave = () => {
  const content = getContent();
  if (!content.trim()) {
    // 置空内容不允许保存：提示并保持编辑器打开，避免静默丢弃
    showToast("回答内容不能为空");
    return;
  }
  emit("save", content.trim());
  emit("update:modelValue", false);
};

const handleCancel = () => {
  emit("update:modelValue", false);
};

const showShortcuts = ref(false);

// 快捷键说明项（Windows 上 Mod 即 Ctrl）
const shortcutItems: { keys: string; desc: string }[] = [
  { keys: "Ctrl+Z", desc: "撤销" },
  { keys: "Ctrl+Y", desc: "重做" },
  { keys: "Ctrl+F", desc: "查找" },
  { keys: "Ctrl+D", desc: "删除当前行" },
  { keys: "Alt+↑ / Alt+↓", desc: "上移 / 下移当前行" },
  { keys: "Ctrl+G / Shift+Ctrl+G", desc: "下一个 / 上一个匹配" },
  { keys: "Ctrl+/", desc: "切换行注释" },
  { keys: "Tab / Shift+Tab", desc: "增加 / 减少缩进" },
  { keys: "Ctrl+A", desc: "全选" },
  { keys: "Home / End", desc: "行首 / 行尾" },
  { keys: "PageUp / PageDown", desc: "向上 / 向下翻页" },
  { keys: "Ctrl+C / X / V", desc: "复制 / 剪切 / 粘贴" },
];

const handleContextMenu = (event: MouseEvent) => {
  emit("contextmenu", event);
};

// 暴露方法给父组件
defineExpose({
  toggleLineNumbers,
  toggleWordWrap,
  undo,
  redo,
  showLineNumbers,
  wordWrap,
  getContent,
  setContent,
});
</script>

<template>
  <Teleport to="body">
    <div v-if="modelValue" class="fullscreen-edit-overlay">
      <div
        ref="containerRef"
        class="fullscreen-edit-container"
        @click.stop
        @contextmenu="handleContextMenu"
      >
        <div class="fullscreen-edit-header">
          <div class="fullscreen-edit-header-left">
            <span class="edit-title">编辑回答</span>
            <div class="edit-view-switch" role="group" aria-label="编辑视图">
              <button
                type="button"
                class="edit-view-btn"
                :aria-pressed="editView === 'source'"
                title="仅显示源码"
                @click="setEditView('source')"
              >
                源码
              </button>
              <button
                type="button"
                class="edit-view-btn"
                :aria-pressed="editView === 'split'"
                :aria-disabled="!splitAvailable"
                :title="splitAvailable ? '左右对照' : '窗口太窄，无法并排预览'"
                @click="setEditView('split')"
              >
                分栏
              </button>
              <button
                type="button"
                class="edit-view-btn"
                :aria-pressed="editView === 'preview'"
                title="仅显示预览"
                @click="setEditView('preview')"
              >
                预览
              </button>
            </div>
          </div>
          <div class="fullscreen-edit-actions">
            <button
              class="btn-action"
              :title="showShortcuts ? '关闭快捷键说明' : '快捷键说明'"
              @click="showShortcuts = !showShortcuts"
            >
              ?
            </button>
            <button class="btn-action btn-undo" @click="undo" title="撤销 (Ctrl+Z)">↩</button>
            <button class="btn-action btn-redo" @click="redo" title="重做 (Ctrl+Y)">↪</button>
            <button class="btn-cancel" @click="handleCancel">取消</button>
            <button class="btn-save" :disabled="isContentEmpty" @click="handleSave">保存</button>
          </div>
        </div>
        <div class="fullscreen-edit-body">
          <div v-show="editView !== 'preview'" class="fullscreen-edit-source">
            <div ref="editorContainer" class="fullscreen-edit-editor" />
          </div>
          <div
            v-if="editView !== 'source'"
            ref="previewScrollRef"
            class="fullscreen-edit-preview"
            role="region"
            aria-label="Markdown 预览"
            tabindex="0"
            @scroll="onPreviewScroll"
            @click="onPreviewClick"
          >
            <MarkdownRenderer :content="previewContent" source-linked />
          </div>
        </div>
        <!-- 快捷键说明浮层 -->
        <div v-if="showShortcuts" class="shortcuts-overlay" @click="showShortcuts = false">
          <div class="shortcuts-panel" @click.stop>
            <div class="shortcuts-panel-header">
              <span class="shortcuts-panel-title">快捷键说明</span>
              <button class="shortcuts-close" @click="showShortcuts = false">×</button>
            </div>
            <table class="shortcuts-table">
              <tbody>
                <tr v-for="item in shortcutItems" :key="item.keys">
                  <td class="shortcuts-keys">
                    <kbd>{{ item.keys }}</kbd>
                  </td>
                  <td class="shortcuts-desc">{{ item.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* 全屏编辑模式 */
.fullscreen-edit-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background-color: var(--color-background);
  display: flex;
  flex-direction: column;
  z-index: var(--z-fullscreen-editor);
}

.fullscreen-edit-container {
  width: 100%;
  height: 100%;
  background-color: var(--color-background);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.fullscreen-edit-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 24px;
  border-bottom: 1px solid var(--color-border);
  background-color: var(--color-surface);
}

.edit-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text);
}

.fullscreen-edit-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.btn-action {
  padding: 6px 12px;
  border: none;
  border-radius: 4px;
  font-size: 16px;
  background-color: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-action:hover {
  background-color: var(--color-hover);
  color: var(--color-text);
}

.btn-save,
.btn-cancel {
  padding: 8px 20px;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-save {
  background-color: var(--color-primary);
  color: white;
}

.btn-save:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.btn-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-cancel {
  background-color: transparent;
  color: var(--color-text-secondary);
  border: 1px solid var(--color-border);
}

.btn-cancel:hover {
  background-color: var(--color-border);
  color: var(--color-text);
}

.fullscreen-edit-editor {
  flex: 1;
  width: 100%;
  overflow: hidden;
  position: relative;
}

/* 快捷键说明浮层：遮罩高于编辑器遮罩，保证浮于其上层 */
.shortcuts-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-highest);
}

.shortcuts-panel {
  position: fixed;
  top: 60px;
  right: 24px;
  min-width: 320px;
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
  padding: 12px;
}

.shortcuts-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.shortcuts-panel-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

.shortcuts-close {
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.shortcuts-close:hover {
  color: var(--color-text);
}

.shortcuts-table {
  width: 100%;
  border-collapse: collapse;
}

.shortcuts-table tr {
  border-bottom: 1px solid var(--color-border);
}

.shortcuts-table tr:last-child {
  border-bottom: none;
}

.shortcuts-keys {
  padding: 6px 8px 6px 0;
  white-space: nowrap;
}

.shortcuts-desc {
  padding: 6px 0 6px 8px;
  font-size: 13px;
  color: var(--color-text);
}

kbd {
  font-family: var(--font-mono);
  font-size: 12px;
  background-color: var(--color-hover);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  padding: 2px 6px;
}

/* CodeMirror 样式调整 */
.fullscreen-edit-editor :deep(.cm-editor) {
  height: 100%;
  font-size: 15px;
}

.fullscreen-edit-editor :deep(.cm-scroller) {
  overflow: auto;
  /* 正文默认界面字体，代码节点由 syntaxHighlighting 的 monospace 规则覆盖为等宽 */
  font-family: var(--font-family);
}

/* 围栏/缩进代码块：装饰器标记的 .cm-code-font 设等宽，语言着色由 oneDark 单独负责，互不干扰 */
.fullscreen-edit-editor :deep(.cm-code-font) {
  font-family: var(--font-mono);
}

/* 行号样式 */
.fullscreen-edit-editor :deep(.cm-lineNumbers) {
  min-width: 40px;
  padding-right: 8px;
  color: var(--color-text-secondary);
  font-size: 12px;
  user-select: none;
}

.fullscreen-edit-editor :deep(.cm-lineNumbers .cm-lineNumber) {
  padding-left: 4px;
}

.fullscreen-edit-editor :deep(.cm-activeLineGutter) {
  background-color: transparent;
}

/* 搜索面板样式 - 极简工业风悬浮胶囊 */
.fullscreen-edit-editor :deep(.cm-panels) {
  position: absolute;
  top: 16px;
  right: 16px;
  left: auto;
  z-index: var(--z-editor-internal);
  width: auto;
}

.fullscreen-edit-editor :deep(.cm-panels.cm-panels-top) {
  background: transparent;
  border: none;
}

/* 搜索面板 - 胶囊容器 */
.fullscreen-edit-editor :deep(.cm-search) {
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 20px;
  padding: 6px 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  box-shadow:
    0 2px 12px rgba(0, 0, 0, 0.15),
    0 0 0 1px rgba(255, 255, 255, 0.05);
}

/* 搜索框样式 - 无边框内嵌 */
.fullscreen-edit-editor :deep(.cm-search input) {
  background-color: transparent;
  border: none;
  border-radius: 16px;
  padding: 6px 10px;
  color: var(--color-text);
  font-size: 14px;
  width: 100px;
  outline: none;
  transition: width 0.2s ease;
}

.fullscreen-edit-editor :deep(.cm-search input):focus {
  width: 130px;
}

/* 按钮基础样式 - 圆形图标按钮 */
.fullscreen-edit-editor :deep(.cm-search button) {
  background-color: transparent;
  border: none;
  border-radius: 50%;
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--color-text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  font-size: 0; /* 隐藏原文字 */
}

.fullscreen-edit-editor :deep(.cm-search button:hover) {
  background-color: var(--color-hover);
  color: var(--color-text);
}

/* next 按钮 - ▼ 下箭头 (根据官方源码，按钮使用 name="next") */
.fullscreen-edit-editor :deep(.cm-search button[name="next"]) {
  font-size: 0;
}

.fullscreen-edit-editor :deep(.cm-search button[name="next"])::before {
  content: "▼";
  font-size: 10px;
}

/* previous 按钮 - ▲ 上箭头 (根据官方源码，按钮使用 name="prev") */
.fullscreen-edit-editor :deep(.cm-search button[name="prev"]) {
  font-size: 0;
}

.fullscreen-edit-editor :deep(.cm-search button[name="prev"])::before {
  content: "▲";
  font-size: 10px;
}

/* 隐藏替换输入框 */
.fullscreen-edit-editor :deep(.cm-search input[placeholder="Replace"]) {
  display: none !important;
}

/* 隐藏 Replace 按钮 */
.fullscreen-edit-editor :deep(.cm-search button[name="replace"]) {
  display: none !important;
}

/* 隐藏 Replace All 按钮 */
.fullscreen-edit-editor :deep(.cm-search button[name="replaceAll"]) {
  display: none !important;
}

/* 隐藏 select 按钮 (显示所有匹配) */
.fullscreen-edit-editor :deep(.cm-search button[name="select"]) {
  display: none !important;
}

/* 隐藏所有选项标签和复选框 */
.fullscreen-edit-editor :deep(.cm-search label) {
  display: none !important;
}

/* 隐藏 br 换行 */
.fullscreen-edit-editor :deep(.cm-search br) {
  display: none !important;
}

/* 搜索索引显示 - 胶囊标签 */
.fullscreen-edit-editor :deep(.cm-search)::after {
  content: attr(data-search-index);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  background-color: rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-text-secondary);
  margin-left: 4px;
  margin-right: 28px;
  min-width: 40px;
}

/* —— 编辑视图切换 —— */
.fullscreen-edit-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.edit-view-switch {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background-color: var(--color-surface);
}

.edit-view-btn {
  padding: 4px 10px;
  border: none;
  border-radius: 4px;
  background-color: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.edit-view-btn:not([aria-disabled="true"]):hover {
  color: var(--color-text);
  background-color: var(--color-hover);
}

.edit-view-btn[aria-pressed="true"] {
  background-color: var(--color-primary);
  color: #fff;
}

.edit-view-btn[aria-disabled="true"] {
  opacity: 0.4;
  cursor: not-allowed;
}

/* —— 源码 / 分栏 / 预览布局 —— */
.fullscreen-edit-body {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.fullscreen-edit-source {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  position: relative;
}

.fullscreen-edit-editor {
  height: 100%;
}

.fullscreen-edit-preview {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow-y: auto;
  box-sizing: border-box;
  padding: 16px 24px;
  border-left: 1px solid var(--color-border);
  background-color: var(--color-background);
  color: var(--color-text);
  font-size: 14px;
  line-height: 1.6;
}

.fullscreen-edit-preview:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

/* 分栏双向点击定位高亮：预览块描边 / 源码对应行底色 */
.fullscreen-edit-preview :deep(.is-preview-located) {
  outline: 2px solid #60a5fa;
  outline-offset: 2px;
}

.fullscreen-edit-editor :deep(.cm-source-line-located) {
  background: rgb(96 165 250 / 0.18);
  box-shadow: inset 2px 0 0 #60a5fa;
}
</style>
