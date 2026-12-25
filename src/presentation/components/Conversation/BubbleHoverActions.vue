<script setup lang="ts">
interface Props {
  groupLabel: string;
  copyLabel: string;
  editLabel: string;
}

defineProps<Props>();

const emit = defineEmits<{
  copy: [];
  edit: [];
}>();
</script>

<template>
  <div class="bubble-actions" role="group" :aria-label="groupLabel">
    <span class="bubble-actions__dots" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </svg>
    </span>
    <div class="bubble-actions__btns">
      <button
        type="button"
        class="bubble-actions__btn"
        :aria-label="copyLabel"
        :title="copyLabel"
        @click="emit('copy')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      </button>
      <button
        type="button"
        class="bubble-actions__btn"
        :aria-label="editLabel"
        :title="editLabel"
        @click="emit('edit')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* 悬浮操作条：默认隐藏并折叠为三个点，展开为复制/编辑两个按钮。
 * 显隐由父气泡的 :hover / :focus-within 触发，展开由自身 :hover / :focus-within 触发；
 * 隐藏只用 opacity，保证键盘与读屏器仍可聚焦到按钮。 */
.bubble-actions {
  position: absolute;
  top: -10px;
  right: 8px;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 26px;
  height: 26px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background-color: var(--color-surface);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
  color: var(--color-text-secondary);
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.bubble-actions__dots {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  /* 装饰性省略号不参与命中检测，展开后不能挡住下方按钮 */
  pointer-events: none;
}

.bubble-actions__dots svg {
  width: 16px;
  height: 16px;
}

.bubble-actions__btns {
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  pointer-events: none;
}

.bubble-actions__btn {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  min-height: 24px;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.bubble-actions__btn svg {
  width: 15px;
  height: 15px;
}

.bubble-actions__btn:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}

.bubble-actions:focus-within {
  width: 52px;
  opacity: 1;
  pointer-events: auto;
}

.bubble-actions:focus-within .bubble-actions__dots {
  opacity: 0;
}

.bubble-actions:focus-within .bubble-actions__btns {
  opacity: 1;
  pointer-events: auto;
}

/* 触屏等无悬停设备：默认直接显示两个按钮，避免无法操作 */
@media (hover: none) {
  .bubble-actions {
    width: 52px;
    opacity: 1;
    pointer-events: auto;
  }

  .bubble-actions__dots {
    opacity: 0;
  }

  .bubble-actions__btns {
    opacity: 1;
    pointer-events: auto;
  }
}

@media (hover: hover) {
  .bubble-actions:hover {
    width: 52px;
    opacity: 1;
    pointer-events: auto;
  }

  .bubble-actions:hover .bubble-actions__dots {
    opacity: 0;
  }

  .bubble-actions:hover .bubble-actions__btns {
    opacity: 1;
    pointer-events: auto;
  }

  .bubble-actions__btn:hover {
    background-color: var(--color-hover);
    color: var(--color-text);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .bubble-actions {
    transition:
      width 0.15s ease,
      opacity 0.15s ease;
  }

  .bubble-actions__dots,
  .bubble-actions__btns {
    transition: opacity 0.15s ease;
  }
}
</style>
