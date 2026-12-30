import { readTextFromClipboard, writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import { isElementOfAnyWindow } from "~/lib/ownerWindow";

export interface FileEditorEditState {
  readonly editable: boolean;
  readonly hasSelection: boolean;
  readonly focusTarget: HTMLElement | null;
  readonly ranges: readonly Range[];
  readonly selectedText: string;
}

/**
 * 判断节点是不是可输入控件。
 * @param node 事件路径上的节点
 * @returns 是 input、textarea 或 contenteditable 时为 true
 */
function isFileEditorEditableElement(node: EventTarget): node is HTMLElement {
  return (
    isElementOfAnyWindow(node) &&
    (node.matches("input, textarea") || (node as HTMLElement).isContentEditable)
  );
}

/**
 * 找到 contenteditable 的根节点，避免把焦点落到内部 span 上。
 * @param node 当前可编辑节点
 * @returns 可编辑根节点
 */
function fileEditorEditableRoot(node: HTMLElement): HTMLElement {
  let current = node;
  while (current.parentElement?.isContentEditable) current = current.parentElement;
  return current;
}

/**
 * 从 shadow root 里找出文件正文节点。
 * @param root diffs-container 的 shadow root
 * @returns 可编辑正文或只读代码节点
 */
function fileEditorSurfaceFromShadow(root: ShadowRoot): HTMLElement | null {
  return root.querySelector<HTMLElement>(
    '[data-content][contenteditable="true"], [data-content], pre',
  );
}

/**
 * 从右键事件里找出应重新聚焦的编辑节点，包含 shadow DOM。
 * @param event 原生 contextmenu 事件
 * @returns 焦点目标；找不到时返回 null
 */
function fileEditorFocusTarget(event: MouseEvent): HTMLElement | null {
  for (const node of event.composedPath()) {
    if (isFileEditorEditableElement(node)) return fileEditorEditableRoot(node);
  }
  for (const node of event.composedPath()) {
    if (
      !isElementOfAnyWindow(node) ||
      !node.matches("diffs-container") ||
      node.shadowRoot === null
    ) {
      continue;
    }
    const inner = fileEditorSurfaceFromShadow(node.shadowRoot);
    if (inner) return inner;
  }
  return event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
}

/**
 * 读取当前选中文本。
 * @param doc 事件所在文档
 * @returns 选中的纯文本
 */
function fileEditorSelectedText(doc: Document): string {
  return doc.getSelection()?.toString() ?? "";
}

/**
 * 判断文档里是否有未折叠选区。
 * @param doc 事件所在文档
 * @returns 有选中文本时为 true
 */
function fileEditorHasSelection(doc: Document): boolean {
  if (fileEditorSelectedText(doc).length > 0) return true;
  const selection = doc.getSelection();
  return selection !== null && selection.rangeCount > 0 && !selection.isCollapsed;
}

/**
 * 记下打开菜单前的选区，避免菜单抢走焦点后选区丢失。
 * @param doc 事件所在文档
 * @returns 克隆后的 Range 列表
 */
function captureFileEditorSelection(doc: Document): readonly Range[] {
  const selection = doc.getSelection();
  if (selection === null || selection.rangeCount === 0) return [];
  return Array.from({ length: selection.rangeCount }, (_, index) =>
    selection.getRangeAt(index).cloneRange(),
  );
}

/**
 * 把打开菜单前的选区恢复回去。
 * @param doc 事件所在文档
 * @param ranges 先前克隆的 Range
 */
function restoreFileEditorSelection(doc: Document, ranges: readonly Range[]): void {
  const selection = doc.getSelection();
  if (selection === null) return;
  selection.removeAllRanges();
  for (const range of ranges) selection.addRange(range);
}

/**
 * 读取右键当下的编辑状态。
 * @param event 原生 contextmenu 事件
 * @returns 能否剪切粘贴、是否有选区、焦点目标和选区快照
 */
export function readFileEditorEditState(event: MouseEvent): FileEditorEditState {
  const doc = event.view?.document ?? document;
  const focusTarget = fileEditorFocusTarget(event);
  const selectedText = fileEditorSelectedText(doc);
  return {
    editable: focusTarget !== null && isFileEditorEditableElement(focusTarget),
    hasSelection: fileEditorHasSelection(doc),
    focusTarget,
    ranges: captureFileEditorSelection(doc),
    selectedText,
  };
}

/**
 * 把焦点和选区恢复到打开菜单前的编辑器。
 * @param state 打开菜单时记下的编辑状态
 */
function restoreFileEditorEditState(state: FileEditorEditState): Document {
  const doc = state.focusTarget?.ownerDocument ?? document;
  state.focusTarget?.focus({ preventScroll: true });
  restoreFileEditorSelection(doc, state.ranges);
  return doc;
}

/**
 * 把当前选区写进剪贴板。先走浏览器复制命令，失败再直接写选中文本。
 * @param state 打开菜单时记下的编辑状态
 * @returns 实际复制到的文本
 */
async function copyFileEditorSelection(state: FileEditorEditState): Promise<string> {
  const doc = restoreFileEditorEditState(state);
  let copiedByEvent = "";
  const onCopy = (event: ClipboardEvent) => {
    copiedByEvent = event.clipboardData?.getData("text/plain") ?? "";
  };
  doc.addEventListener("copy", onCopy);
  doc.execCommand("copy");
  doc.removeEventListener("copy", onCopy);
  if (copiedByEvent.length > 0) return copiedByEvent;
  const text = fileEditorSelectedText(doc) || state.selectedText;
  if (text.length === 0) return "";
  await writeTextToClipboard(text);
  return text;
}

/**
 * 执行剪切。
 * @param state 打开菜单时记下的编辑状态
 */
export async function runFileEditorCut(state: FileEditorEditState): Promise<void> {
  if (!state.editable) return;
  const copied = await copyFileEditorSelection(state);
  if (copied.length === 0) return;
  const doc = restoreFileEditorEditState(state);
  if (doc.execCommand("cut")) return;
  const selection = doc.getSelection();
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return;
  selection.deleteFromDocument();
  state.focusTarget?.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * 执行复制。
 * @param state 打开菜单时记下的编辑状态
 */
export async function runFileEditorCopy(state: FileEditorEditState): Promise<void> {
  await copyFileEditorSelection(state);
}

/**
 * 选中当前文件正文。
 * @param state 打开菜单时记下的编辑状态
 */
export function runFileEditorSelectAll(state: FileEditorEditState): void {
  const doc = restoreFileEditorEditState(state);
  const target = state.focusTarget;
  if (target === null) {
    doc.execCommand("selectAll");
    return;
  }
  const range = doc.createRange();
  range.selectNodeContents(target);
  const selection = doc.getSelection();
  if (selection === null) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * 执行粘贴。桌面端走原生 paste，网页端再退回剪贴板读取。
 * @param state 打开菜单时记下的编辑状态
 */
export async function runFileEditorPaste(state: FileEditorEditState): Promise<void> {
  const doc = restoreFileEditorEditState(state);
  const bridge = doc.defaultView?.desktopBridge;
  if (bridge?.pasteAsText) {
    await bridge.pasteAsText();
    return;
  }
  if (doc.execCommand("paste")) return;
  const text = await readTextFromClipboard();
  if (text.length === 0) return;
  doc.execCommand("insertText", false, text);
}
