export type AnswerEditView = "source" | "split" | "preview";

export const ANSWER_EDIT_VIEW_STORAGE_KEY = "chat-manager-answer-edit-view";

// 与 paim note 相同的分栏最小宽度：窗口过窄时不并排显示
export const ANSWER_SPLIT_MIN_WIDTH = 700;

export function isAnswerEditView(value: unknown): value is AnswerEditView {
  return value === "source" || value === "split" || value === "preview";
}

/** 分栏不可用（窗口过窄）时回退到源码；其余情况保持用户偏好 */
export function resolveAnswerEditView(
  preference: AnswerEditView,
  splitAvailable: boolean,
): AnswerEditView {
  return preference === "split" && !splitAvailable ? "source" : preference;
}

/** 按滚动比例把一侧的 scrollTop 映射到另一侧（简化版分栏滚动同步，越界钳到范围） */
export function mapScrollTop(currentTop: number, currentMax: number, targetMax: number): number {
  if (currentMax <= 0 || targetMax <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, currentTop / currentMax));
  return ratio * targetMax;
}

export interface SourceLineSpan {
  startLine: number;
  endLine: number;
}

/**
 * 源码行 → 预览块下标：优先命中包含该行的块；
 * 空行 / 块外时取下一块（尾后取上一块）；无块返回 -1。
 * 传入的块需按源码顺序排列。
 */
export function findPreviewBlockForLine(spans: readonly SourceLineSpan[], line: number): number {
  if (spans.length === 0) return -1;
  for (let i = 0; i < spans.length; i += 1) {
    const block = spans[i]!;
    if (line >= block.startLine && line <= block.endLine) return i;
    if (line < block.startLine) return i;
  }
  return spans.length - 1;
}

/** 预览块内点击位置（clientY）→ 1-based 源码行号：按块内纵向比例映射，单行块直接返回起始行。 */
export function lineFromBlockClick(
  startLine: number,
  endLine: number,
  top: number,
  height: number,
  clientY: number,
): number {
  const first = Math.min(startLine, endLine);
  const last = Math.max(startLine, endLine);
  if (last <= first || !Number.isFinite(height) || height <= 0 || !Number.isFinite(clientY)) {
    return first;
  }
  const count = last - first + 1;
  const ratio = Math.min(1, Math.max(0, (clientY - top) / height));
  const offset = Math.min(count - 1, Math.floor(ratio * count));
  return first + offset;
}
