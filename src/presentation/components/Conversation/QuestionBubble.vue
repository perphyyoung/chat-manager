<script setup lang="ts">
import { ref, inject, computed } from "vue";
import ContextMenu, { type MenuItem } from "../common/ContextMenu.vue";
import BubbleHoverActions from "./BubbleHoverActions.vue";
import QuestionEditDialog from "../Question/QuestionEditDialog.vue";

interface Props {
  text: string;
  questionId: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  showInList: [questionId: string];
  showInDocumentList: [questionId: string];
}>();

const showToast = inject("showToast") as (message: string) => void;

const contextMenu = ref({
  show: false,
  x: 0,
  y: 0,
});

const showEditDialog = ref(false);

const contextMenuItems = computed<MenuItem[]>(() => [
  {
    text: "复制",
    action: copyText,
  },
  {
    text: "编辑",
    action: openEditDialog,
  },
  {
    text: "在问题列表中显示",
    action: showInQuestionList,
  },
  {
    text: "在文档列表中显示",
    action: showInDocumentList,
  },
]);

function handleContextMenu(e: MouseEvent) {
  e.preventDefault();
  contextMenu.value = {
    show: true,
    x: e.clientX,
    y: e.clientY,
  };
}

function closeContextMenu() {
  contextMenu.value.show = false;
}

async function copyText() {
  try {
    await navigator.clipboard.writeText(props.text);
    showToast("问题已复制");
  } catch {
    showToast("复制失败");
  }
  closeContextMenu();
}

function openEditDialog() {
  closeContextMenu();
  showEditDialog.value = true;
}

function showInQuestionList() {
  emit("showInList", props.questionId);
  closeContextMenu();
}

function showInDocumentList() {
  emit("showInDocumentList", props.questionId);
  closeContextMenu();
}
</script>

<template>
  <div class="question-bubble">
    <div class="question-bubble__content" @contextmenu="handleContextMenu">
      {{ text }}
      <BubbleHoverActions
        group-label="问题操作"
        copy-label="复制问题"
        edit-label="编辑问题"
        @copy="copyText"
        @edit="openEditDialog"
      />
    </div>
    <!-- 右键菜单 -->
    <ContextMenu
      :show="contextMenu.show"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :items="contextMenuItems"
      @close="closeContextMenu"
    />
    <!-- 编辑问题对话框 -->
    <QuestionEditDialog
      v-if="showEditDialog"
      :question-id="questionId"
      :initial-text="text"
      @close="showEditDialog = false"
    />
  </div>
</template>

<style scoped>
/* 问题气泡：右对齐，主题色背景，白色文字
 * 在浅色和深色主题下保持不变
 */
.question-bubble {
  display: flex;
  justify-content: flex-end;
  margin-left: auto;
  max-width: 70%;
}

.question-bubble__content {
  position: relative;
  padding: 12px 16px;
  background-color: var(--color-primary); /* 主题色（蓝色/紫色等） */
  color: white; /* 固定白色文字 */
  border-radius: 12px 12px 12px 4px; /* 左上、左下、右下圆角，右上小圆角 */
  font-size: 14px;
  line-height: 1.5;
  word-wrap: break-word;
}

/* 悬浮操作条：仅悬停气泡或键盘焦点进入时显示（组件自身再控制折叠/展开） */
.question-bubble__content:hover :deep(.bubble-actions),
.question-bubble__content:focus-within :deep(.bubble-actions) {
  opacity: 1;
  pointer-events: auto;
}
</style>
