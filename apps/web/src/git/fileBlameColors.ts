const BLAME_COMMIT_COLOR_CLASS = [
  "bg-info/15",
  "bg-success/15",
  "bg-warning/15",
  "bg-primary/15",
  "bg-guest/20",
  "bg-update/15",
  "bg-error/10",
  "bg-accent",
] as const;

/**
 * 取出某一档提交颜色对应的背景 class。
 * @param colorIndex 颜色下标
 * @returns Tailwind 背景 class
 */
export function blameCommitColorClass(colorIndex: number): string {
  return BLAME_COMMIT_COLOR_CLASS[colorIndex % BLAME_COMMIT_COLOR_CLASS.length] ?? "bg-muted/30";
}
