import { formatFilePathForClipboard } from "@t3tools/client-runtime/media-actions";
import { resolveWorkspaceFilePath } from "@t3tools/shared/path";

/**
 * 把工作区相对路径收成剪贴板用的正斜杠路径。
 * @param relativePath 文件相对路径
 * @returns 规范化后的相对路径
 */
export function clipboardRelativeFilePath(relativePath: string): string {
  return relativePath.replaceAll("\\", "/");
}

/**
 * 把相对路径解析成剪贴板用的绝对路径。
 * @param cwd 工作区根目录
 * @param relativePath 文件相对路径
 * @returns 格式化后的绝对路径
 */
export function clipboardAbsoluteFilePath(cwd: string, relativePath: string): string {
  const absolutePath = resolveWorkspaceFilePath(relativePath, cwd);
  return formatFilePathForClipboard(absolutePath, absolutePath);
}
