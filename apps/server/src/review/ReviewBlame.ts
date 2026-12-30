import {
  REVIEW_BLAME_MAX_LINES,
  type ReviewFileBlameCommit,
  type ReviewFileBlameInput,
  type ReviewFileBlameResult,
} from "@t3tools/contracts/review";
import { GitCommandError } from "@t3tools/contracts/git";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import type * as GitVcsDriver from "../vcs/GitVcsDriver.ts";

const FULL_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;
const BLAME_TIMEOUT_MS = 20_000;
const MAX_BLAME_OUTPUT_BYTES = 8 * 1024 * 1024;
const BLAME_HEADER = /^([0-9a-f]{40}|[0-9a-f]{64}) (\d+) (\d+)(?: (\d+))?$/i;

function gitError(
  cwd: string,
  operation: string,
  detail: string,
  cause?: unknown,
): GitCommandError {
  return new GitCommandError({
    operation,
    command: "git",
    cwd,
    detail,
    ...(cause === undefined ? {} : { cause }),
  });
}

/** Workspace-relative file path that cannot escape the review cwd. */
export function isWorkspaceRelativeBlamePath(path: string): boolean {
  if (path.length === 0 || path.length > 4_096) return false;
  if (path.includes("\0") || path.includes("\n") || path.includes("\r")) return false;
  const normalized = path.replaceAll("\\", "/");
  if (normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) return false;
  return normalized.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

function authoredAtFromUnix(value: string): string | null {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return null;
  return DateTime.formatIso(DateTime.makeUnsafe(seconds * 1_000));
}

/**
 * Parse `git blame --line-porcelain` into unique commits and a per-line index.
 * Returns null when the output is truncated or malformed.
 */
export function parseReviewBlamePorcelain(stdout: string): ReviewFileBlameResult | null {
  if (stdout.length === 0) return { commits: [], lines: [] };
  const rows = stdout.replaceAll("\r\n", "\n").split("\n");
  const commits: ReviewFileBlameCommit[] = [];
  const commitIndexBySha = new Map<string, number>();
  const lines: number[] = [];
  let index = 0;

  while (index < rows.length) {
    const header = rows[index] ?? "";
    if (header.length === 0 && index === rows.length - 1) break;
    const match = BLAME_HEADER.exec(header);
    if (match === null) return null;
    const sha = (match[1] ?? "").toLowerCase();
    if (!FULL_SHA.test(sha)) return null;
    index += 1;

    let author = "";
    let authoredAt = "";
    let subject = "";
    let sawContent = false;
    while (index < rows.length) {
      const row = rows[index] ?? "";
      index += 1;
      if (row.startsWith("\t")) {
        sawContent = true;
        break;
      }
      if (row.startsWith("author ")) author = row.slice("author ".length);
      else if (row.startsWith("author-time ")) {
        authoredAt = authoredAtFromUnix(row.slice("author-time ".length)) ?? "";
      } else if (row.startsWith("summary ")) subject = row.slice("summary ".length);
    }
    if (!sawContent || author.length === 0 || authoredAt.length === 0) return null;

    let commitIndex = commitIndexBySha.get(sha);
    if (commitIndex === undefined) {
      commitIndex = commits.length;
      commitIndexBySha.set(sha, commitIndex);
      commits.push({ sha, author, authoredAt, subject });
    }
    lines.push(commitIndex);
    if (lines.length > REVIEW_BLAME_MAX_LINES) return null;
  }

  return { commits, lines };
}

export const getReviewFileBlame = Effect.fn("ReviewBlame.get")(function* (
  git: GitVcsDriver.GitVcsDriver["Service"],
  input: ReviewFileBlameInput,
): Effect.fn.Return<ReviewFileBlameResult, GitCommandError> {
  if (!isWorkspaceRelativeBlamePath(input.path)) {
    return yield* gitError(
      input.cwd,
      "ReviewBlame.path",
      "Blame path must stay inside the workspace.",
    );
  }
  const relativePath = input.path.replaceAll("\\", "/");
  const result = yield* git.execute({
    operation: "ReviewBlame.blame",
    cwd: input.cwd,
    args: ["blame", "--line-porcelain", "--", relativePath],
    timeoutMs: BLAME_TIMEOUT_MS,
    maxOutputBytes: MAX_BLAME_OUTPUT_BYTES,
    allowNonZeroExit: true,
  });
  if (result.stdoutTruncated) {
    return yield* gitError(input.cwd, "ReviewBlame.blame", "Blame output is too large.");
  }
  if (result.exitCode !== 0) {
    const detail = result.stderr.trim() || "Could not blame this file.";
    return yield* gitError(input.cwd, "ReviewBlame.blame", detail);
  }
  const parsed = parseReviewBlamePorcelain(result.stdout);
  if (parsed === null) {
    return yield* gitError(input.cwd, "ReviewBlame.blame", "Could not parse git blame.");
  }
  return parsed;
});
