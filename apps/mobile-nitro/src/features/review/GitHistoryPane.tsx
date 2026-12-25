import { REVIEW_HISTORY_PAGE_SIZE } from "@t3tools/contracts/review";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { msg } from "gt-i18n";
import { useState } from "react";
import { ScrollView, Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { useOptionalAtomValue } from "../../state/optionalAtom.ts";
import { reviewEnvironment } from "../../state/review.ts";
import { Button } from "../../ui/Button.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";

export function GitHistoryPane(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string | null;
  readonly onClose: () => void;
}) {
  const m = useMessages();
  const theme = useTheme();
  const [offset, setOffset] = useState(0);
  const [headSha, setHeadSha] = useState<string | null>(null);
  const [commitSha, setCommitSha] = useState<string | null>(null);
  const historyAtom =
    props.cwd === null
      ? null
      : reviewEnvironment.history({
          environmentId: props.environmentId,
          input: {
            cwd: props.cwd,
            offset,
            ...(headSha === null || offset === 0 ? {} : { headSha }),
          },
        });
  const historyResult = useOptionalAtomValue(historyAtom);
  const history = historyResult === null ? null : AsyncResult.getOrElse(historyResult, () => null);
  const commitAtom =
    props.cwd === null || commitSha === null
      ? null
      : reviewEnvironment.diffPreview({
          environmentId: props.environmentId,
          input: { cwd: props.cwd, commitSha },
        });
  const commitResult = useOptionalAtomValue(commitAtom);
  const commitDiff =
    commitResult === null
      ? null
      : (AsyncResult.getOrElse(commitResult, () => null)?.sources[0]?.diff ?? null);

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <View layout={{ flexDirection: "row", justifyContent: "space-between", padding: 16 }}>
        <Text fontSize={18} fontWeight="semibold" color={theme.foreground}>
          {commitSha ? m(msg("Commit")) : m(msg("History"))}
        </Text>
        <Button
          tone="text"
          label={commitSha ? m(msg("Back")) : m(msg("Close"))}
          onPress={() => {
            if (commitSha) {
              setCommitSha(null);
              return;
            }
            props.onClose();
          }}
        />
      </View>
      <ScrollView layout={{ flex: 1, paddingLeft: 16, paddingRight: 16 }}>
        {commitSha ? (
          <Text fontSize={12} color={theme.foreground}>
            {commitDiff ?? m(msg("Loading commit..."))}
          </Text>
        ) : (history?.commits.length ?? 0) === 0 ? (
          <Text fontSize={14} color={theme.muted}>
            {m(msg("No commits found."))}
          </Text>
        ) : (
          history?.commits.map((commit) => (
            <Pressable
              key={commit.sha}
              onPress={() => setCommitSha(commit.sha)}
              layout={{ paddingTop: 12, paddingBottom: 12 }}
            >
              <Text fontSize={14} color={theme.foreground}>
                {commit.subject}
              </Text>
              <Text fontSize={12} color={theme.muted}>
                {`${commit.sha.slice(0, 7)} · ${commit.author}`}
              </Text>
            </Pressable>
          ))
        )}
        {commitSha ? null : (
          <View layout={{ flexDirection: "row", gap: 8, paddingTop: 16, paddingBottom: 16 }}>
            {offset > 0 ? (
              <Button
                tone="secondary"
                label={m(msg("Previous"))}
                onPress={() => setOffset(Math.max(0, offset - REVIEW_HISTORY_PAGE_SIZE))}
              />
            ) : null}
            {history?.hasMore ? (
              <Button
                tone="secondary"
                label={m(msg("Next"))}
                onPress={() => {
                  if (history.headSha) setHeadSha(history.headSha);
                  setOffset(offset + REVIEW_HISTORY_PAGE_SIZE);
                }}
              />
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
