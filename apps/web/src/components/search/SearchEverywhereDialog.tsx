import {
  filterSearchEverywherePaths,
  nextSearchEverywhereTab,
  SEARCH_EVERYWHERE_TABS,
  searchEverywhereActionMatches,
  searchEverywhereFileName,
  searchEverywherePreviewWindow,
  searchEverywhereSymbolName,
  type SearchEverywhereTab,
} from "@t3tools/client-runtime/search-everywhere";
import { AuthFilesystemReadScope } from "@t3tools/contracts/auth";
import { STATIC_KEYBINDING_COMMANDS, type KeybindingCommand } from "@t3tools/contracts/keybindings";
import type { ProjectContentMatch } from "@t3tools/contracts/project";
import { T, useGT, useMessages } from "gt-react";
import { SearchIcon, ZapIcon } from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";

import { useActiveProjectTarget, type ActiveProjectTarget } from "~/hooks/useActiveProjectTarget";
import { useTheme } from "~/hooks/useTheme";
import { cn } from "~/lib/utils";
import { useRightPanelStore } from "~/rightPanelStore";
import { runMainWindowCommand } from "~/shortcuts/dispatcher";
import { useProjectContentSearch } from "~/state/queries";
import { readEnvironmentScope } from "~/state/session";

import { PierreEntryIcon } from "../chat/PierreEntryIcon";
import { commandLabel } from "../settings/KeybindingsSettings.logic";
import { useProjectFilePickerQuery, useProjectFileQuery } from "../files/projectFilesQueryState";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ScrollArea } from "../ui/scroll-area";
import { Spinner } from "../ui/spinner";
import { Toggle } from "../ui/toggle";
import { HighlightedSearchLine } from "./HighlightedSearchLine";

const FILE_RESULT_LIMIT = 80;
const ACTION_RESULT_LIMIT = 40;
const TEXT_RESULT_LIMIT = 40;
const PREVIEW_RADIUS = 8;

interface SearchEverywhereDialogProps {
  readonly onOpenChange: (open: boolean) => void;
  readonly initialTab: SearchEverywhereTab;
}

type SearchEverywhereItem =
  | {
      readonly kind: "file";
      readonly id: string;
      readonly path: string;
      readonly title: string;
      readonly directory: string;
    }
  | {
      readonly kind: "action";
      readonly id: string;
      readonly command: KeybindingCommand;
      readonly title: string;
    }
  | {
      readonly kind: "text";
      readonly id: string;
      readonly match: ProjectContentMatch;
    };

function directoryFromPath(path: string): string {
  const separator = path.lastIndexOf("/");
  return separator === -1 ? "" : path.slice(0, separator);
}

function fileItem(path: string, tab: SearchEverywhereTab): SearchEverywhereItem {
  const title =
    tab === "symbols" || tab === "classes"
      ? searchEverywhereSymbolName(path)
      : searchEverywhereFileName(path);
  return {
    kind: "file",
    id: `file:${path}`,
    path,
    title,
    directory: directoryFromPath(path),
  };
}

function SearchEverywhereTabButton(props: {
  readonly label: string;
  readonly active: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "h-8 shrink-0 px-2.5 text-sm",
        props.active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
      onMouseDown={(event) => event.preventDefault()}
      onClick={props.onClick}
    >
      {props.label}
    </button>
  );
}

function SearchEverywhereOption(props: {
  readonly active: boolean;
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Toggle
      aria-label={props.label}
      pressed={props.active}
      size="segmented"
      variant="segmented"
      onMouseDown={(event) => event.preventDefault()}
      onClick={props.onClick}
    >
      {props.children}
    </Toggle>
  );
}

function EmptySearchEverywhere() {
  return (
    <div className="flex h-full flex-col" data-testid="search-everywhere">
      <p className="m-auto px-6 text-center text-muted-foreground text-sm">
        <T>Open a project to search its files.</T>
      </p>
    </div>
  );
}

function buildSearchEverywhereItems(input: {
  readonly tab: SearchEverywhereTab;
  readonly query: string;
  readonly filePaths: ReadonlyArray<string>;
  readonly matches: ReadonlyArray<ProjectContentMatch>;
  readonly resolve: ReturnType<typeof useMessages>;
}): SearchEverywhereItem[] {
  const next: SearchEverywhereItem[] = [];
  const wantsFiles =
    input.tab === "all" ||
    input.tab === "files" ||
    input.tab === "classes" ||
    input.tab === "symbols";
  const wantsActions = input.tab === "all" || input.tab === "actions";
  const wantsText = input.tab === "all" || input.tab === "text";
  if (wantsFiles) {
    const paths = filterSearchEverywherePaths(
      input.filePaths,
      input.tab === "all" ? "files" : input.tab,
    );
    const visiblePaths = input.tab === "all" ? paths.slice(0, 20) : paths;
    for (const path of visiblePaths) next.push(fileItem(path, input.tab));
  }
  if (wantsActions) {
    let actionCount = 0;
    for (const command of STATIC_KEYBINDING_COMMANDS) {
      const title = commandLabel(command, input.resolve);
      if (!searchEverywhereActionMatches(title, input.query)) continue;
      next.push({ kind: "action", id: `action:${command}`, command, title });
      actionCount += 1;
      if (actionCount >= ACTION_RESULT_LIMIT) break;
    }
  }
  if (wantsText && input.query.trim().length > 0) {
    for (const match of input.matches.slice(0, TEXT_RESULT_LIMIT)) {
      next.push({
        kind: "text",
        id: `text:${match.path}:${match.lineNumber}`,
        match,
      });
    }
  }
  return next;
}

function SearchEverywherePreview(props: {
  readonly target: ActiveProjectTarget;
  readonly path: string | null;
  readonly lineNumber: number | undefined;
  readonly match: ProjectContentMatch | null;
}) {
  const { resolvedTheme } = useTheme();
  const file = useProjectFileQuery(
    props.target.environmentId,
    props.target.cwd,
    props.path,
    props.path !== null,
  );
  if (props.path === null) {
    return (
      <div className="flex h-36 items-center justify-center text-muted-foreground text-xs">
        <T>Select a result to preview it.</T>
      </div>
    );
  }
  if (file.isPending) {
    return (
      <div className="flex h-36 items-center justify-center gap-2 text-muted-foreground text-xs">
        <Spinner size="sm" />
        <T>Loading preview…</T>
      </div>
    );
  }
  if (file.error || file.data === null) {
    return (
      <div className="flex h-36 items-center justify-center px-4 text-center text-muted-foreground text-xs">
        {file.error ?? <T>Preview unavailable.</T>}
      </div>
    );
  }
  const preview = searchEverywherePreviewWindow(
    file.data.contents,
    props.lineNumber,
    PREVIEW_RADIUS,
  );
  return (
    <ScrollArea className="h-36" scrollFade>
      <div className="px-3 py-2 font-mono text-xs">
        {preview.lines.map((line, index) => {
          const lineNumber = preview.startLine + index;
          const focused = props.lineNumber === lineNumber;
          return (
            <div
              className={cn("flex min-w-0 gap-3 leading-5", focused && "bg-accent/50")}
              key={lineNumber}
            >
              <span className="w-8 shrink-0 text-right text-muted-foreground tabular-nums">
                {lineNumber}
              </span>
              <span className="min-w-0 truncate">
                {focused && props.match ? (
                  <HighlightedSearchLine
                    match={props.match}
                    path={props.path ?? ""}
                    theme={resolvedTheme}
                  />
                ) : (
                  line
                )}
              </span>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

function OpenSearchEverywhere(
  props: SearchEverywhereDialogProps & { readonly target: ActiveProjectTarget },
) {
  const { target } = props;
  const gt = useGT();
  const messages = useMessages();
  const { resolvedTheme } = useTheme();
  const [tab, setTab] = useState<SearchEverywhereTab>(props.initialTab);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);

  const fileSearch = useProjectFilePickerQuery(
    target.environmentId,
    target.cwd,
    query,
    FILE_RESULT_LIMIT,
    undefined,
    messages,
  );
  const contentSearch = useProjectContentSearch(
    {
      environmentId: target.environmentId,
      cwd: target.cwd,
      query,
      caseSensitive,
      wholeWord,
      useRegex,
    },
    messages,
  );

  const tabLabels: Record<SearchEverywhereTab, string> = {
    all: gt`All`,
    classes: gt`Classes`,
    files: gt`Files`,
    symbols: gt`Symbols`,
    actions: gt`Actions`,
    text: gt`Text`,
  };

  const filePaths = fileSearch.entries
    .filter((entry) => entry.kind === "file")
    .map((entry) => entry.path);
  const items = buildSearchEverywhereItems({
    tab,
    query,
    filePaths,
    matches: contentSearch.matches,
    resolve: messages,
  });
  const resultStamp = `${tab}\n${query}\n${filePaths.join("\n")}\n${contentSearch.matches
    .map((match) => `${match.path}:${match.lineNumber}`)
    .join("\n")}`;
  const [stamp, setStamp] = useState(resultStamp);
  if (stamp !== resultStamp) {
    setStamp(resultStamp);
    setSelectedIndex(0);
  }
  const selected = items[selectedIndex] ?? null;
  const selectedPath =
    selected?.kind === "file"
      ? selected.path
      : selected?.kind === "text"
        ? selected.match.path
        : null;
  const selectedLine = selected?.kind === "text" ? selected.match.lineNumber : undefined;
  const selectedMatch = selected?.kind === "text" ? selected.match : null;
  const canOpenFiles =
    fileSearch.error === null &&
    readEnvironmentScope(target.environmentId, AuthFilesystemReadScope);

  const openItem = (item: SearchEverywhereItem) => {
    if (item.kind === "action") {
      props.onOpenChange(false);
      const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
      runMainWindowCommand(item.command, event);
      return;
    }
    if (!canOpenFiles) return;
    props.onOpenChange(false);
    useRightPanelStore
      .getState()
      .openFile(
        target.threadRef,
        item.kind === "file" ? item.path : item.match.path,
        item.kind === "text" ? item.match.lineNumber : undefined,
      );
  };

  const openSelected = () => {
    if (!selected) return;
    openItem(selected);
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Tab") {
      event.preventDefault();
      setTab((current) => nextSearchEverywhereTab(current, event.shiftKey ? -1 : 1));
      return;
    }
    if (event.key === "ArrowDown" && items.length > 0) {
      event.preventDefault();
      setSelectedIndex((current) => (current + 1) % items.length);
      return;
    }
    if (event.key === "ArrowUp" && items.length > 0) {
      event.preventDefault();
      setSelectedIndex((current) => (current - 1 + items.length) % items.length);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      openSelected();
    }
  };

  const pending =
    (tab !== "actions" && tab !== "text" && fileSearch.isPending) ||
    ((tab === "all" || tab === "text") && contentSearch.isPending);
  const error =
    tab === "text" || tab === "all" ? (contentSearch.error ?? fileSearch.error) : fileSearch.error;
  const showTextOptions = tab === "text" || tab === "all";

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="search-everywhere">
      <div className="flex items-center gap-1 overflow-x-auto border-b px-2">
        {SEARCH_EVERYWHERE_TABS.map((entry) => (
          <SearchEverywhereTabButton
            active={tab === entry}
            key={entry}
            label={tabLabels[entry]}
            onClick={() => setTab(entry)}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <Input
            aria-label={gt`Search Everywhere`}
            autoFocus
            dir="ltr"
            placeholder={gt`Type to search files, symbols, actions, and text`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
          />
        </div>
        {showTextOptions ? (
          <div className="flex shrink-0 items-center gap-0.5">
            <SearchEverywhereOption
              active={caseSensitive}
              label={gt`Match case`}
              onClick={() => setCaseSensitive((current) => !current)}
            >
              {/* oxlint-disable-next-line t3code/no-untranslated-copy -- match-case glyph; the label carries the meaning */}
              {"Aa"}
            </SearchEverywhereOption>
            <SearchEverywhereOption
              active={wholeWord}
              label={gt`Match whole word`}
              onClick={() => setWholeWord((current) => !current)}
            >
              <span className="underline decoration-2 underline-offset-2">ab</span>
            </SearchEverywhereOption>
            <SearchEverywhereOption
              active={useRegex}
              label={gt`Use regular expression`}
              onClick={() => setUseRegex((current) => !current)}
            >
              .*
            </SearchEverywhereOption>
          </div>
        ) : null}
      </div>
      <div className="min-h-0 flex-1">
        {items.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-muted-foreground text-sm">
            {pending ? (
              <span className="flex items-center gap-2">
                <Spinner size="sm" />
                <T>Searching…</T>
              </span>
            ) : error ? (
              <span className="text-destructive">{error}</span>
            ) : (
              gt`No results found.`
            )}
          </div>
        ) : (
          <ScrollArea className="h-full">
            <div className="py-1">
              {items.map((item, index) => (
                <button
                  type="button"
                  className={cn(
                    "flex h-8 w-full min-w-0 items-center gap-2 px-3 text-left text-sm hover:bg-accent/60",
                    index === selectedIndex && "bg-accent",
                  )}
                  key={item.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSelectedIndex(index);
                    openItem(item);
                  }}
                >
                  {item.kind === "action" ? (
                    <ZapIcon className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <PierreEntryIcon
                      className="size-4"
                      kind="file"
                      pathValue={item.kind === "file" ? item.path : item.match.path}
                      theme={resolvedTheme}
                    />
                  )}
                  <span className="min-w-0 truncate font-medium">
                    {item.kind === "text"
                      ? `${searchEverywhereFileName(item.match.path)}:${item.match.lineNumber}`
                      : item.title}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground text-xs" dir="ltr">
                    {item.kind === "file"
                      ? item.directory
                      : item.kind === "text"
                        ? item.match.lineContent
                        : item.command}
                  </span>
                </button>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>
      <div className="border-t">
        <SearchEverywherePreview
          lineNumber={selectedLine}
          match={selectedMatch}
          path={selectedPath}
          target={target}
        />
        <div className="flex h-9 items-center justify-between gap-3 border-t px-3 text-xs">
          <span className="min-w-0 truncate text-muted-foreground" dir="ltr">
            {selectedPath ?? ""}
          </span>
          <Button disabled={selected === null} size="xs" variant="ghost" onClick={openSelected}>
            {gt`Open`}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SearchEverywhereDialog(props: SearchEverywhereDialogProps) {
  const target = useActiveProjectTarget();
  if (!target) return <EmptySearchEverywhere />;
  return <OpenSearchEverywhere {...props} target={target} />;
}
