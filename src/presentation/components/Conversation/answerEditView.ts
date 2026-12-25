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
