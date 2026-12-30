import type { ContextMenuItem } from "@t3tools/contracts/ipc";
import { msg } from "gt-react";

import type { MessageResolver } from "~/i18n/messages";

export type FileEditorContextMenuAction =
  | "cut"
  | "copy"
  | "paste"
  | "select-all"
  | "copy-relative-path"
  | "copy-absolute-path"
  | "toggle-blame";

/**
 * 组装文件编辑器右键菜单：先放原来的剪切/复制/粘贴/全选，再放路径和 Blame。
 * @param input 当前能否编辑、是否有选区，以及路径和 Blame 开关
 * @returns 右键菜单项
 */
export function buildFileEditorContextMenuItems(input: {
  readonly canCut: boolean;
  readonly canCopy: boolean;
  readonly canPaste: boolean;
  readonly canSelectAll: boolean;
  readonly canCopyRelative: boolean;
  readonly canCopyAbsolute: boolean;
  readonly canBlame: boolean;
  readonly blameOpen: boolean;
  readonly resolve: MessageResolver;
}): readonly ContextMenuItem<FileEditorContextMenuAction>[] {
  const items: ContextMenuItem<FileEditorContextMenuAction>[] = [
    {
      id: "cut",
      label: input.resolve(msg({ context: "Edit menu item" })`Cut`),
      disabled: !input.canCut,
    },
    {
      id: "copy",
      label: input.resolve(msg({ context: "Edit menu item" })`Copy`),
      disabled: !input.canCopy,
    },
    {
      id: "paste",
      label: input.resolve(msg({ context: "Edit menu item" })`Paste`),
      disabled: !input.canPaste,
    },
    {
      id: "select-all",
      label: input.resolve(msg({ context: "Edit menu item" })`Select All`),
      disabled: !input.canSelectAll,
    },
  ];
  const extras: ContextMenuItem<FileEditorContextMenuAction>[] = [];
  if (input.canCopyRelative) {
    extras.push({
      id: "copy-relative-path",
      label: input.resolve(msg("Copy relative path")),
    });
  }
  if (input.canCopyAbsolute) {
    extras.push({
      id: "copy-absolute-path",
      label: input.resolve(msg("Copy absolute path")),
    });
  }
  if (input.canBlame) {
    extras.push({
      id: "toggle-blame",
      label: input.blameOpen
        ? input.resolve(msg("Close annotations"))
        : input.resolve(msg("Annotate with Git Blame")),
    });
  }
  const firstExtra = extras[0];
  if (firstExtra === undefined) return items;
  return [...items, { ...firstExtra, separatorBefore: true }, ...extras.slice(1)];
}
