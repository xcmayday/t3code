import type { ReviewFileBlameCommit, ReviewFileBlameResult } from "@t3tools/contracts/review";

const ZERO_SHA = /^(?:0{40}|0{64})$/;
const BLAME_COLOR_COUNT = 8;

export interface BlameLineView {
  readonly label: string;
  readonly title: string;
  readonly sha: string;
  readonly colorIndex: number;
  readonly uncommitted: boolean;
}

/**
 * 判断 SHA 是否表示尚未提交的本地改动。
 * @param sha 提交哈希
 * @returns 全 0 哈希时为 true
 */
export function isUncommittedBlameSha(sha: string): boolean {
  return ZERO_SHA.test(sha);
}

/**
 * 取出某一行对应的提交。
 * @param blame 整份文件的 blame 结果
 * @param lineNumber 从 1 开始的行号
 * @returns 该行提交；越界时返回 null
 */
export function blameCommitForLine(
  blame: ReviewFileBlameResult,
  lineNumber: number,
): ReviewFileBlameCommit | null {
  const index = blame.lines[lineNumber - 1];
  if (index === undefined) return null;
  return blame.commits[index] ?? null;
}

/**
 * 把作者时间收成 Rider 风格的日期。
 * @param authoredAt ISO 时间
 * @returns YYYY-MM-DD；无效时返回 ?
 */
export function blameCommitDate(authoredAt: string): string {
  const date = authoredAt.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "?";
}

/**
 * 取出用于 gutter 展示的短修订号。
 * @param sha 完整提交哈希
 * @returns 7 位短哈希；未提交时返回空串
 */
export function blameCommitRevision(sha: string): string {
  if (isUncommittedBlameSha(sha)) return "";
  return sha.slice(0, 7);
}

/**
 * 按提交哈希选出稳定的颜色档位，用来区分不同提交。
 * @param sha 提交哈希
 * @returns 0 到 7 的颜色下标
 */
function blameCommitColorIndex(sha: string): number {
  let hash = 0;
  for (let index = 0; index < sha.length; index += 1) {
    hash = (hash * 31 + sha.charCodeAt(index)) >>> 0;
  }
  return hash % BLAME_COLOR_COUNT;
}

/**
 * 组装一行 Blame 的可见文本：日期、作者、短修订号。
 * @param commit 该行提交
 * @returns 单行标签
 */
function blameLineLabel(commit: ReviewFileBlameCommit): string {
  const author = commit.author.trim() || "?";
  const date = blameCommitDate(commit.authoredAt);
  const revision = blameCommitRevision(commit.sha);
  return revision.length > 0 ? `${date} ${author} ${revision}` : `${date} ${author}`;
}

/**
 * 组装 Blame 悬停说明。
 * @param commit 该行提交
 * @returns 多行说明文本
 */
export function blameLineTitle(commit: ReviewFileBlameCommit): string {
  const sha = isUncommittedBlameSha(commit.sha) ? commit.author : commit.sha;
  return [commit.author, commit.authoredAt, commit.subject, sha].filter(Boolean).join("\n");
}

/**
 * 生成整份文件每一行的 Blame 展示数据。Rider 一样每行都写，不留空。
 * @param blame 整份文件的 blame 结果
 * @returns 与文件行一一对应的展示数据
 */
export function blameRowsForFile(blame: ReviewFileBlameResult): BlameLineView[] {
  return blame.lines.map((_, index) => {
    const commit = blameCommitForLine(blame, index + 1);
    if (commit === null) {
      return {
        label: "",
        title: "",
        sha: "",
        colorIndex: 0,
        uncommitted: false,
      };
    }
    return {
      label: blameLineLabel(commit),
      title: blameLineTitle(commit),
      sha: commit.sha,
      colorIndex: blameCommitColorIndex(commit.sha),
      uncommitted: isUncommittedBlameSha(commit.sha),
    };
  });
}

/**
 * 生成整份文件每一行的 Blame 标签。
 * @param blame 整份文件的 blame 结果
 * @returns 每行一条标签
 */
export function blameLabelsForFile(blame: ReviewFileBlameResult): string[] {
  return blameRowsForFile(blame).map((row) => row.label);
}
