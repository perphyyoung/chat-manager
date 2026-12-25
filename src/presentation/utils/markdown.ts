import { load } from "js-yaml";
import { Marked } from "marked";
import { createHighlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { escapeHtml, escapeRegex } from "../../common/html";

// 语言别名映射：将常见的非标准语言标识符映射到 Shiki 语言 id，未识别的语言回退 "text"
const LANGUAGE_ALIASES: Record<string, string> = {
  "c++": "cpp",
  "c#": "csharp",
  js: "javascript",
  ts: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  yml: "yaml",
  dockerfile: "docker",
};

// 渲染层代码高亮使用 Shiki（替代 Prism）：
// - Shiki token 严格按行分组不跨行，规避嵌套语言（vue 的 <script>）跨行 token 被切行拆坏的问题
// - 纯 JS 正则引擎免 WASM 加载；模块加载时完成初始化，之后 codeToHtml 同步可用
const highlighter = await createHighlighter({
  langs: [
    "javascript",
    "typescript",
    "python",
    "java",
    "css",
    "json",
    "markdown",
    "bash",
    "sql",
    "yaml",
    "rust",
    "go",
    "jsx",
    "tsx",
    "scss",
    "docker",
    "nginx",
    "c",
    "cpp",
    "csharp",
    "html",
    "vue",
    "ruby",
    "text",
  ],
  // 主题与编辑器 CodeMirror 的 oneDark 视觉呼应
  themes: ["one-dark-pro"],
  engine: createJavaScriptRegexEngine(),
});

function resolveLang(lang?: string): string {
  const mapped = LANGUAGE_ALIASES[lang || ""] || lang;
  return mapped && highlighter.getLoadedLanguages().includes(mapped as never) ? mapped : "text";
}

// 自定义代码块渲染：Shiki 高亮 HTML 自带主题内联样式（背景/前景色），保留其 <pre> 属性让主题生效
function renderCodeBlock({ text, lang }: { text: string; lang?: string }): string {
  const codeText = text.replace(/\n$/, "");
  const shikiHtml = highlighter.codeToHtml(codeText, {
    lang: resolveLang(lang),
    theme: "one-dark-pro",
  });
  const preAttrs = shikiHtml.match(/^<pre([^>]*)>[\s\S]*<\/pre>/)?.[1] ?? "";
  const inner = shikiHtml.replace(/^<pre[^>]*>/, "").replace(/<\/pre>\s*$/, "");
  // 语言徽标：渲染层直接读取代码块已声明的 lang，不改源码；无语言（``` 后为空）时不显示
  const badge = lang ? `<span class="code-block-lang">${escapeHtml(lang)}</span>` : "";
  // 行号列与代码列分离：行号按代码物理行数生成（Shiki token 不跨行，物理行数 = 源码行数），与代码列横向并排
  const lineCount = codeText.split("\n").length;
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1).join("\n");
  const lines = `<span class="code-lines" aria-hidden="true">${lineNumbers}</span>`;
  return `<pre${preAttrs}>${badge}<button class="code-copy-btn" type="button">复制</button>${lines}${inner}</pre>`;
}

export const marked = new Marked();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderer = new (marked as any).Renderer();
renderer.code = renderCodeBlock;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
marked.setOptions({ renderer } as any);

marked.setOptions({
  breaks: true, // 支持换行符转换为 <br>
  gfm: true, // 支持 GitHub Flavored Markdown
});

interface SourceLineToken {
  raw?: string;
  sourceLine?: number;
  sourceEndLine?: number;
}

// 独立的 Marked 实例：仅在编辑预览需要时给顶层块附加 data-source-line / data-source-end-line，
// 避免影响普通气泡渲染的 HTML
const sourceMarked = new Marked({ breaks: true, gfm: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sourceRenderer = new (sourceMarked as any).Renderer();
const sourceBlockRenderers = [
  "heading",
  "paragraph",
  "blockquote",
  "list",
  "table",
  "html",
  "hr",
] as const;

function addSourceLineAttrs(html: string, token: SourceLineToken): string {
  if (typeof token.sourceLine !== "number") return html;
  const endLine = typeof token.sourceEndLine === "number" ? token.sourceEndLine : token.sourceLine;
  const attrs = ` data-source-line="${token.sourceLine}" data-source-end-line="${endLine}"`;
  return html.replace(/^<([a-zA-Z][\w-]*)/, `<$1${attrs}`);
}

for (const name of sourceBlockRenderers) {
  const original = sourceRenderer[name];
  sourceRenderer[name] = function (this: unknown, token: SourceLineToken) {
    return addSourceLineAttrs(String(original.call(this, token)), token);
  };
}

sourceRenderer.code = function (token: SourceLineToken & { text: string; lang?: string }) {
  return addSourceLineAttrs(renderCodeBlock(token), token);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
sourceMarked.setOptions({ renderer: sourceRenderer } as any);

function countNewlines(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) count += 1;
  }
  return count;
}

// marked v18 的 token 没有 markdown-it 的 map，这里按 raw 在原文中的偏移推导顶层块起止行
function annotateSourceLines(body: string, tokens: SourceLineToken[], lineOffset: number): void {
  let cursor = 0;
  let currentLine = 1;
  for (const token of tokens) {
    const raw = typeof token.raw === "string" ? token.raw : "";
    if (!raw) continue;
    const index = body.indexOf(raw, cursor);
    if (index >= 0) {
      currentLine += countNewlines(body.slice(cursor, index));
      cursor = index;
    }
    const trimmed = raw.replace(/[\r\n]+$/, "");
    token.sourceLine = lineOffset + currentLine;
    token.sourceEndLine = lineOffset + currentLine + countNewlines(trimmed);
    currentLine += countNewlines(raw);
    cursor += raw.length;
  }
}

function renderSourceLinked(body: string, lineOffset: number): string {
  const tokens = sourceMarked.lexer(body);
  annotateSourceLines(body, tokens as unknown as SourceLineToken[], lineOffset);
  return sourceMarked.parser(tokens) as string;
}

export interface ParsedMarkdown {
  frontmatter: Record<string, unknown> | null;
  html: string;
}

export interface ParseMarkdownOptions {
  /** 为顶层块附加 data-source-line / data-source-end-line（编辑分栏点击定位用） */
  sourceLinked?: boolean;
}

/**
 * 解析 Markdown 内容（含 YAML frontmatter）
 * @param content - Markdown 文本
 * @param options - 渲染选项
 * @returns frontmatter 对象和渲染后的 HTML
 */
export function parseMarkdown(content: string, options: ParseMarkdownOptions = {}): ParsedMarkdown {
  const sourceLinked = options.sourceLinked === true;
  const renderBody = (body: string, lineOffset: number): string =>
    sourceLinked ? renderSourceLinked(body, lineOffset) : (marked.parse(body) as string);

  const match = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (match) {
    try {
      const frontmatter = load(match[1]!) as Record<string, unknown>;
      const body = match[2]!;
      const lineOffset = countNewlines(content.slice(0, content.length - body.length));
      return { frontmatter, html: renderBody(body, lineOffset) };
    } catch {
      // YAML 解析失败时回退到整体渲染
      return { frontmatter: null, html: renderBody(content, 0) };
    }
  }
  return { frontmatter: null, html: renderBody(content, 0) };
}

/**
 * 在 HTML 中高亮搜索关键词
 * @param html - 渲染后的 HTML
 * @param keyword - 搜索关键词（正则模式下为正则表达式）
 * @param regexMode - 是否正则模式：正则模式直接用 keyword 构造 RegExp 匹配；
 *                    普通模式按字面量匹配，多词逐个高亮（兼容 FTS5 分词匹配）
 * @returns 高亮后的 HTML
 */
export function highlightSearchText(html: string, keyword: string, regexMode = false): string {
  if (!keyword.trim()) return html;
  if (regexMode) {
    try {
      const regex = new RegExp(keyword, "gi");
      return html.replace(regex, (match) => {
        // 匹配片段可能含 HTML 特殊字符，转义后再包标签，防注入
        return `<span class="search-highlight">${escapeHtml(match)}</span>`;
      });
    } catch {
      return html;
    }
  }
  // 普通模式：按空白拆词逐个高亮，兼容 FTS5 分词匹配（命中任意词即高亮）
  const words = keyword.split(/\s+/).filter(Boolean);
  if (words.length === 0) return html;
  let result = html;
  for (const word of words) {
    const escapedWord = escapeHtml(word);
    const regex = new RegExp(`(${escapeRegex(escapedWord)})`, "gi");
    result = result.replace(regex, '<span class="search-highlight">$1</span>');
  }
  return result;
}
