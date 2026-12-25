import {
  REVIEW_HISTORY_PAGE_SIZE,
  type ReviewHistoryCommit,
  type ReviewHistoryInput,
  type ReviewHistoryResult,
} from "@t3tools/contracts/review";
import { GitCommandError } from "@t3tools/contracts/git";
import * as Effect from "effect/Effect";

import type * as GitVcsDriver from "../vcs/GitVcsDriver.ts";

const FULL_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;
const MAX_SEARCH_SCAN = 2_000;
const PAGE_TIMEOUT_MS = 15_000;
const MAX_PAGE_OUTPUT_BYTES = 2 * 1024 * 1024;

const GIT_LOG_ARGS = [
  "log",
  "-z",
  "--no-notes",
  "--no-show-signature",
  "--encoding=UTF-8",
  "--format=%H%x00%s%x00%an%x00%aI",
] as const;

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

function parseLog(stdout: string): ReviewHistoryCommit[] | null {
  if (stdout.length > 0 && !stdout.endsWith("\0")) return null;
  const fields = stdout.split("\0");
  const complete = fields.length - 1;
  const commits: ReviewHistoryCommit[] = [];
  for (let index = 0; index + 3 < complete; index += 4) {
    const sha = fields[index] ?? "";
    const subject = fields[index + 1] ?? "";
    const author = fields[index + 2] ?? "";
    const authoredAt = fields[index + 3] ?? "";
    if (!FULL_SHA.test(sha) || authoredAt.length === 0) return null;
    commits.push({ sha: sha.toLowerCase(), subject, author, authoredAt });
  }
  return commits;
}

function matchesSearch(commit: ReviewHistoryCommit, needle: string): boolean {
  return (
    commit.sha.includes(needle) ||
    commit.subject.toLowerCase().includes(needle) ||
    commit.author.toLowerCase().includes(needle)
  );
}

const resolveRevision = Effect.fn("ReviewHistory.resolveRevision")(function* (
  git: GitVcsDriver.GitVcsDriver["Service"],
  cwd: string,
  branch: string | undefined,
) {
  const trimmed = branch?.trim() ?? "";
  if (trimmed.length === 0 || trimmed === "HEAD") {
    const head = yield* git.execute({
      operation: "ReviewHistory.resolveHead",
      cwd,
      args: ["rev-parse", "--verify", "--quiet", "--end-of-options", "HEAD^{commit}"],
      allowNonZeroExit: true,
    });
    if (head.exitCode !== 0) {
      if (head.exitCode === 1 && head.stderr.trim() === "") return null;
      return yield* gitError(cwd, "ReviewHistory.resolveHead", "Could not resolve HEAD.");
    }
    const sha = head.stdout.trim().toLowerCase();
    if (!FULL_SHA.test(sha)) {
      return yield* gitError(cwd, "ReviewHistory.resolveHead", "Could not parse HEAD.");
    }
    return sha;
  }
  if (trimmed.startsWith("-") || trimmed.includes("..") || trimmed.includes("@{")) {
    return yield* gitError(cwd, "ReviewHistory.resolveRevision", "Invalid branch name.");
  }
  const candidates = trimmed.startsWith("refs/")
    ? [`${trimmed}^{commit}`]
    : [`refs/heads/${trimmed}^{commit}`, `refs/remotes/${trimmed}^{commit}`];
  for (const candidate of candidates) {
    const result = yield* git.execute({
      operation: "ReviewHistory.resolveRevision",
      cwd,
      args: ["rev-parse", "--verify", "--quiet", "--end-of-options", candidate],
      allowNonZeroExit: true,
    });
    const sha = result.stdout.trim().toLowerCase();
    if (result.exitCode === 0 && FULL_SHA.test(sha)) return sha;
  }
  return yield* gitError(cwd, "ReviewHistory.resolveRevision", "Branch not found.");
});

export const listReviewHistory = Effect.fn("ReviewHistory.list")(function* (
  git: GitVcsDriver.GitVcsDriver["Service"],
  input: ReviewHistoryInput,
): Effect.fn.Return<ReviewHistoryResult, GitCommandError> {
  let headSha: string | null;
  if (input.headSha !== undefined) {
    const snapshot = yield* git.execute({
      operation: "ReviewHistory.resolveSnapshot",
      cwd: input.cwd,
      args: ["rev-parse", "--verify", "--quiet", "--end-of-options", `${input.headSha}^{commit}`],
      allowNonZeroExit: true,
    });
    const sha = snapshot.stdout.trim().toLowerCase();
    if (snapshot.exitCode !== 0 || !FULL_SHA.test(sha)) {
      return yield* gitError(
        input.cwd,
        "ReviewHistory.resolveSnapshot",
        "History snapshot is gone.",
      );
    }
    headSha = sha;
  } else {
    headSha = yield* resolveRevision(git, input.cwd, input.branch);
  }
  if (headSha === null) return { commits: [], hasMore: false, headSha: null };

  const search = input.search?.trim().toLowerCase() ?? "";
  const offset = input.offset ?? 0;
  if (search.length === 0) {
    const result = yield* git.execute({
      operation: "ReviewHistory.readPage",
      cwd: input.cwd,
      args: [
        ...GIT_LOG_ARGS,
        `--skip=${offset}`,
        `--max-count=${REVIEW_HISTORY_PAGE_SIZE + 1}`,
        headSha,
        "--",
      ],
      timeoutMs: PAGE_TIMEOUT_MS,
      maxOutputBytes: MAX_PAGE_OUTPUT_BYTES,
    });
    if (result.stdoutTruncated) {
      return yield* gitError(input.cwd, "ReviewHistory.readPage", "History page is too large.");
    }
    const commits = parseLog(result.stdout);
    if (commits === null) {
      return yield* gitError(input.cwd, "ReviewHistory.readPage", "Could not parse git history.");
    }
    return {
      commits: commits.slice(0, REVIEW_HISTORY_PAGE_SIZE),
      hasMore: commits.length > REVIEW_HISTORY_PAGE_SIZE,
      headSha,
    };
  }

  const result = yield* git.execute({
    operation: "ReviewHistory.search",
    cwd: input.cwd,
    args: [...GIT_LOG_ARGS, `--max-count=${MAX_SEARCH_SCAN}`, headSha, "--"],
    timeoutMs: 20_000,
    maxOutputBytes: MAX_PAGE_OUTPUT_BYTES,
  });
  const scanned = parseLog(result.stdoutTruncated ? `${result.stdout}\0` : result.stdout);
  if (scanned === null) {
    return yield* gitError(input.cwd, "ReviewHistory.search", "Could not parse git history.");
  }
  const matched = scanned.filter((commit) => matchesSearch(commit, search));
  return {
    commits: matched.slice(offset, offset + REVIEW_HISTORY_PAGE_SIZE),
    hasMore: matched.length > offset + REVIEW_HISTORY_PAGE_SIZE || result.stdoutTruncated,
    headSha,
  };
});
