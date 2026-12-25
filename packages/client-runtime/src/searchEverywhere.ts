export type SearchEverywhereTab = "all" | "classes" | "files" | "symbols" | "actions" | "text";

export const SEARCH_EVERYWHERE_TABS: readonly SearchEverywhereTab[] = [
  "all",
  "classes",
  "files",
  "symbols",
  "actions",
  "text",
];

const SOURCE_FILE_EXTENSIONS = new Set([
  "c",
  "cc",
  "cpp",
  "cxx",
  "h",
  "hh",
  "hpp",
  "hxx",
  "cs",
  "lua",
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "java",
  "kt",
  "kts",
  "swift",
  "go",
  "rs",
  "m",
  "mm",
  "php",
  "rb",
  "scala",
  "vue",
  "svelte",
]);

export function searchEverywhereFileName(path: string): string {
  const separator = path.lastIndexOf("/");
  return separator === -1 ? path : path.slice(separator + 1);
}

export function searchEverywhereFileExtension(path: string): string {
  const name = searchEverywhereFileName(path);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export function searchEverywhereSymbolName(path: string): string {
  const name = searchEverywhereFileName(path);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? name : name.slice(0, dot);
}

export function isSearchEverywhereSourcePath(path: string): boolean {
  return SOURCE_FILE_EXTENSIONS.has(searchEverywhereFileExtension(path));
}

export function isSearchEverywhereClassPath(path: string): boolean {
  if (!isSearchEverywhereSourcePath(path)) return false;
  const symbol = searchEverywhereSymbolName(path);
  return /^[A-Z]/.test(symbol) || /_C$/i.test(symbol);
}

export function filterSearchEverywherePaths(
  paths: ReadonlyArray<string>,
  tab: SearchEverywhereTab,
): string[] {
  if (tab === "files" || tab === "all") return [...paths];
  if (tab === "symbols") return paths.filter(isSearchEverywhereSourcePath);
  if (tab === "classes") return paths.filter(isSearchEverywhereClassPath);
  return [];
}

export function nextSearchEverywhereTab(
  tab: SearchEverywhereTab,
  direction: 1 | -1,
): SearchEverywhereTab {
  const index = SEARCH_EVERYWHERE_TABS.indexOf(tab);
  const next = (index + direction + SEARCH_EVERYWHERE_TABS.length) % SEARCH_EVERYWHERE_TABS.length;
  return SEARCH_EVERYWHERE_TABS[next]!;
}

export function searchEverywherePreviewWindow(
  contents: string,
  focusLine: number | undefined,
  radius: number,
): { readonly startLine: number; readonly lines: ReadonlyArray<string> } {
  const lines = contents.split(/\r?\n/);
  if (lines.length === 0) return { startLine: 1, lines: [] };
  const focus = Math.min(Math.max(focusLine ?? 1, 1), lines.length);
  const start = Math.max(1, focus - radius);
  const end = Math.min(lines.length, focus + radius);
  return { startLine: start, lines: lines.slice(start - 1, end) };
}

export function searchEverywhereActionMatches(label: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  return label.toLowerCase().includes(needle);
}
