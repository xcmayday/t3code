import type { ReviewFileBlameResult } from "@t3tools/contracts/review";
import {
  blameCommitDate,
  blameCommitForLine,
  blameCommitRevision,
  blameLineTitle,
  blameRowsForFile,
  isUncommittedBlameSha,
} from "@t3tools/client-runtime/git/file-blame";
import { useGT } from "gt-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Spinner } from "~/components/ui/spinner";
import { observeResize } from "~/lib/observeResize";

import { blameCommitColorClass } from "./fileBlameColors";

interface BlameRow {
  readonly lineNumber: number;
  readonly top: number;
  readonly height: number;
}

/**
 * 从编辑器 DOM 里量出当前可见行的位置。同一行若出现多次，取更宽的那一块。
 * @param container 包含编辑器和 Blame 槽的容器
 * @returns 可见行的行号与几何信息
 */
function collectBlameRows(container: HTMLElement): BlameRow[] {
  const containerRect = container.getBoundingClientRect();
  const rows = new Map<number, BlameRow & { width: number }>();
  const hosts = container.querySelectorAll("diffs-container");
  const roots: ParentNode[] = [container];
  hosts.forEach((host) => {
    if (host.shadowRoot) roots.push(host.shadowRoot);
  });
  for (const root of roots) {
    root.querySelectorAll<HTMLElement>("[data-line]").forEach((element) => {
      const lineNumber = Number(element.getAttribute("data-line"));
      if (!Number.isInteger(lineNumber) || lineNumber < 1) return;
      const rect = element.getBoundingClientRect();
      if (rect.height <= 0) return;
      const current = rows.get(lineNumber);
      if (current !== undefined && current.width >= rect.width) return;
      rows.set(lineNumber, {
        lineNumber,
        top: rect.top - containerRect.top,
        height: rect.height,
        width: rect.width,
      });
    });
  }
  return [...rows.values()].map(({ lineNumber, top, height }) => ({ lineNumber, top, height }));
}

/**
 * 在文件左侧画出 Rider 风格的 Blame 槽：每行显示日期、作者、修订号，并用颜色区分提交。
 */
function FileBlameGutter(props: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly blame: ReviewFileBlameResult | null;
  readonly pending: boolean;
  readonly error: string | null;
  readonly dirty: boolean;
  readonly onOpenCommit?: ((sha: string) => void) | undefined;
}) {
  const gt = useGT();
  const [rows, setRows] = useState<BlameRow[]>([]);
  const blame = props.blame;
  const lineViews = blame === null ? [] : blameRowsForFile(blame);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures Pierre's virtualized line boxes after paint and scroll
  useEffect(() => {
    const container = props.containerRef.current;
    if (container === null) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      setRows(collectBlameRows(container));
    };
    const schedule = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(measure);
    };
    schedule();
    container.addEventListener("scroll", schedule, true);
    const stopResize = observeResize(container, schedule);
    const mutation = new MutationObserver(schedule);
    mutation.observe(container, { childList: true, subtree: true });
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      container.removeEventListener("scroll", schedule, true);
      stopResize();
      mutation.disconnect();
    };
  }, [props.containerRef]);

  return (
    <div className="relative w-60 max-w-[46%] shrink-0 overflow-hidden border-r border-border bg-muted/30 text-2xs leading-none text-muted-foreground">
      {props.dirty ? (
        <div className="border-b border-border px-2 py-1 text-3xs text-warning">
          {gt`Unsaved edits may shift blame lines.`}
        </div>
      ) : null}
      {props.pending ? (
        <div className="flex h-full items-center justify-center">
          <Spinner className="size-4" />
        </div>
      ) : props.error ? (
        <div className="p-2 text-destructive">{props.error}</div>
      ) : blame === null ? null : (
        rows.map((row) => {
          const commit = blameCommitForLine(blame, row.lineNumber);
          const view = lineViews[row.lineNumber - 1];
          if (commit === null || view === undefined) return null;
          const clickable = props.onOpenCommit !== undefined && !isUncommittedBlameSha(commit.sha);
          const revision = blameCommitRevision(commit.sha);
          return (
            <SharedTooltipTrigger
              key={`${row.lineNumber}:${row.top}`}
              label={blameLineTitle(commit)}
              render={
                <button
                  type="button"
                  disabled={!clickable}
                  className={`absolute right-0 left-0 flex items-center gap-1 truncate px-2 text-left disabled:cursor-default ${blameCommitColorClass(view.colorIndex)}`}
                  style={{ top: row.top, height: row.height }}
                  onClick={() => {
                    if (clickable) props.onOpenCommit?.(commit.sha);
                  }}
                >
                  <span className="shrink-0 tabular-nums">
                    {blameCommitDate(commit.authoredAt)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{commit.author.trim() || "?"}</span>
                  {revision.length > 0 ? (
                    <span className="shrink-0 font-mono">{revision}</span>
                  ) : null}
                </button>
              }
            />
          );
        })
      )}
    </div>
  );
}

/**
 * 打开 Blame 时把 gutter 和文件内容并排。
 */
export function FileBlameLayout(props: {
  readonly open: boolean;
  readonly blame: ReviewFileBlameResult | null;
  readonly pending: boolean;
  readonly error: string | null;
  readonly dirty: boolean;
  readonly onOpenCommit?: ((sha: string) => void) | undefined;
  readonly children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={containerRef} className="flex min-h-0 flex-1">
      {props.open ? (
        <FileBlameGutter
          containerRef={containerRef}
          blame={props.blame}
          pending={props.pending}
          error={props.error}
          dirty={props.dirty}
          onOpenCommit={props.onOpenCommit}
        />
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{props.children}</div>
    </div>
  );
}
