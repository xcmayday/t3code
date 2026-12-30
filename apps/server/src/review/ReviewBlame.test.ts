import { assert, describe, it } from "@effect/vitest";

import { isWorkspaceRelativeBlamePath, parseReviewBlamePorcelain } from "./ReviewBlame.ts";

const PORCELAIN = `7ddb370e41b491749f3c2b55508475b9a7e63376 1 1 2
author xcmayday
author-mail <dev@example.test>
author-time 1798207539
author-tz +0800
committer xcmayday
committer-mail <dev@example.test>
committer-time 1798207539
committer-tz +0800
summary first commit
filename FEATURES.md
	# 功能汇总
7ddb370e41b491749f3c2b55508475b9a7e63376 2 2
author xcmayday
author-mail <dev@example.test>
author-time 1798207539
author-tz +0800
committer xcmayday
committer-mail <dev@example.test>
committer-time 1798207539
committer-tz +0800
summary first commit
filename FEATURES.md
	
4391b9ab25318248438d1fff3e43c74e272bfccc 3 3 1
author xcmayday
author-mail <dev@example.test>
author-time 1798208831
author-tz +0800
committer xcmayday
committer-mail <dev@example.test>
committer-time 1798208831
committer-tz +0800
summary second commit
filename FEATURES.md
	next line
`;

describe("ReviewBlame", () => {
  it("parses line-porcelain into unique commits and per-line indexes", () => {
    const parsed = parseReviewBlamePorcelain(PORCELAIN);
    assert.deepStrictEqual(parsed, {
      commits: [
        {
          sha: "7ddb370e41b491749f3c2b55508475b9a7e63376",
          author: "xcmayday",
          authoredAt: "2026-12-25T14:05:39.000Z",
          subject: "first commit",
        },
        {
          sha: "4391b9ab25318248438d1fff3e43c74e272bfccc",
          author: "xcmayday",
          authoredAt: "2026-12-25T14:27:11.000Z",
          subject: "second commit",
        },
      ],
      lines: [0, 0, 1],
    });
  });

  it("rejects blame paths that leave the workspace", () => {
    assert.strictEqual(isWorkspaceRelativeBlamePath("src/index.ts"), true);
    assert.strictEqual(isWorkspaceRelativeBlamePath("apps/web/src/file Context.ts"), true);
    assert.strictEqual(isWorkspaceRelativeBlamePath("../secret"), false);
    assert.strictEqual(isWorkspaceRelativeBlamePath("src/../../etc/passwd"), false);
    assert.strictEqual(isWorkspaceRelativeBlamePath("/etc/passwd"), false);
    assert.strictEqual(isWorkspaceRelativeBlamePath("C:/Windows/notepad.exe"), false);
    assert.strictEqual(isWorkspaceRelativeBlamePath("src/./index.ts"), false);
  });
});
