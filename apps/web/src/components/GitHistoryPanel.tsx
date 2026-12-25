import { T, useGT } from "gt-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { REVIEW_HISTORY_PAGE_SIZE } from "@t3tools/contracts/review";
import { HistoryIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { RefreshIcon } from "~/components/ui/refresh-icon";
import { useFilesystemReadAccess } from "~/state/filesystem";
import { useEnvironmentQuery } from "~/state/query";
import { reviewEnvironment } from "~/state/review";
import { vcsEnvironment } from "~/state/vcs";

export default function GitHistoryPanel(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string | null;
  readonly visible: boolean;
  readonly onOpenCommit: (commitSha: string) => void;
}) {
  const gt = useGT();
  const [branch, setBranch] = useState("HEAD");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [headSha, setHeadSha] = useState<string | null>(null);
  const fileAccess = useFilesystemReadAccess(props.environmentId);
  const environmentId = props.environmentId;
  const cwd = props.cwd;

  const refsQuery = useEnvironmentQuery(
    props.visible && environmentId && cwd
      ? vcsEnvironment.listRefs({
          environmentId,
          input: { cwd, refKind: "all", includeMatchingRemoteRefs: true, limit: 200 },
        })
      : null,
  );
  const historyQuery = useEnvironmentQuery(
    props.visible && environmentId && cwd && fileAccess.canReadFiles
      ? reviewEnvironment.history({
          environmentId,
          input: {
            cwd,
            ...(branch === "HEAD" ? {} : { branch }),
            ...(search.trim() === "" ? {} : { search: search.trim() }),
            offset,
            ...(headSha === null || offset === 0 ? {} : { headSha }),
          },
        })
      : null,
  );

  const branches = [
    { value: "HEAD", label: "HEAD" },
    ...(refsQuery.data?.refs ?? []).map((ref) => ({ value: ref.name, label: ref.name })),
  ];
  const commits = historyQuery.data?.commits ?? [];

  const resetPage = () => {
    setOffset(0);
    setHeadSha(null);
  };

  if (!cwd) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-sm text-muted-foreground">
        <T>Open a project to browse repository history.</T>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <HistoryIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <select
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm"
          value={branch}
          aria-label={gt`History branch`}
          onChange={(event) => {
            setBranch(event.target.value);
            resetPage();
          }}
        >
          {branches.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={gt`Refresh history`}
          onClick={() => {
            resetPage();
            historyQuery.refresh();
          }}
        >
          <RefreshIcon size="sm" refreshing={historyQuery.isPending} />
        </Button>
      </div>
      <div className="border-b border-border px-3 py-2">
        <Input
          size="sm"
          value={search}
          placeholder={gt`Search commits`}
          aria-label={gt`Search commits`}
          onChange={(event) => {
            setSearch(event.target.value);
            resetPage();
          }}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {!fileAccess.canReadFiles ? (
          <p className="p-3 text-sm text-muted-foreground">
            <T>This connection cannot read repository history.</T>
          </p>
        ) : historyQuery.error ? (
          <p className="p-3 text-sm text-muted-foreground">{historyQuery.error}</p>
        ) : commits.length === 0 && historyQuery.isPending ? (
          <p className="p-3 text-sm text-muted-foreground">
            <T>Loading history...</T>
          </p>
        ) : commits.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">
            <T>No commits found.</T>
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {commits.map((commit) => (
              <li key={`${commit.sha}:${commit.authoredAt}`}>
                <button
                  type="button"
                  className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-accent"
                  onClick={() => props.onOpenCommit(commit.sha)}
                >
                  <span className="truncate text-sm">{commit.subject}</span>
                  <span className="flex gap-2 text-xs text-muted-foreground">
                    <span className="font-mono">{commit.sha.slice(0, 7)}</span>
                    <span className="truncate">{commit.author}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2 p-3">
          {offset > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOffset(Math.max(0, offset - REVIEW_HISTORY_PAGE_SIZE))}
            >
              <T>Previous</T>
            </Button>
          ) : null}
          {historyQuery.data?.hasMore ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (historyQuery.data?.headSha) setHeadSha(historyQuery.data.headSha);
                setOffset(offset + REVIEW_HISTORY_PAGE_SIZE);
              }}
            >
              <T>Next</T>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
