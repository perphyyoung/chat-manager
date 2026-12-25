<script setup lang="ts">
import { ref, onMounted, nextTick, inject, useId } from "vue";
import { useDocumentStore } from "../../stores/document";

interface Props {
  questionId: string;
  initialText: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  close: [];
}>();

const showToast = inject<(message: string) => void>("showToast");
const documentStore = useDocumentStore();

const titleId = useId();
const text = ref(props.initialText);
const isSaving = ref(false);
const inputRef = ref<HTMLInputElement | null>(null);

// 文本编辑类输入打开即聚焦，减少一次点击（design.md）
onMounted(async () => {
  await nextTick();
  inputRef.value?.focus();
});

async function confirmEdit() {
  const trimmed = text.value.trim();
  if (!trimmed) {
    // 空问题不允许保存，提示并保持对话框打开
    showToast?.("问题不能为空");
    return;
  }
  if (isSaving.value) return;

  isSaving.value = true;
  try {
    await documentStore.updateQuestionText(props.questionId, trimmed);
    emit("close");
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : "未知错误";
    window.electronAPI.renderLog("error", `[QuestionEditDialog] 保存问题失败: ${errorMsg}`);
    showToast?.(`保存失败：${errorMsg}`);
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <div class="question-edit-modal">
    <div class="dialog" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <h3 :id="titleId">编辑问题</h3>
      <div class="dialog-field">
        <label>问题文本</label>
        <input
          ref="inputRef"
          v-model="text"
          type="text"
          placeholder="请输入问题"
          class="dialog-input"
          @keyup.enter="confirmEdit"
        />
      </div>
      <div class="dialog-actions">
        <button class="btn-secondary" @click="emit('close')">取消</button>
        <button class="btn-primary" :disabled="!text.trim() || isSaving" @click="confirmEdit">
          {{ isSaving ? "保存中..." : "保存" }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.question-edit-modal {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--z-modal);
}

.dialog {
  background-color: var(--color-surface);
  border-radius: 12px;
  padding: 24px;
  width: 400px;
  max-width: 90vw;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
}

.dialog h3 {
  margin: 0 0 16px 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--color-text);
}

.dialog-field {
  margin-bottom: 16px;
}

.dialog-field label {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
  color: var(--color-text-secondary);
}

.dialog-input {
  width: 100%;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  font-size: 14px;
  background-color: var(--color-background);
  color: var(--color-text);
  box-sizing: border-box;
}

.dialog-input:focus {
  outline: none;
  border-color: var(--color-primary);
}

.dialog-actions {
  display: flex;
  gap: 12px;
  margin-top: 20px;
}

.dialog-actions .btn-primary,
.dialog-actions .btn-secondary {
  flex: 1;
}

.btn-secondary {
  padding: 8px 16px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background-color: transparent;
  color: var(--color-text);
  font-size: 14px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.btn-secondary:hover {
  background-color: var(--color-background);
}

.btn-primary {
  padding: 8px 16px;
  border: none;
  border-radius: 6px;
  background-color: var(--color-primary);
  color: white;
  font-size: 14px;
  cursor: pointer;
  transition: opacity 0.2s;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
