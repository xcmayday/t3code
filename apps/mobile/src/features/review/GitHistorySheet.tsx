import { REVIEW_HISTORY_PAGE_SIZE } from "@t3tools/contracts/review";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { useEnvironmentQuery } from "../../state/query";
import { reviewEnvironment } from "../../state/review";

export function GitHistorySheet(props: {
  readonly visible: boolean;
  readonly environmentId: EnvironmentId;
  readonly cwd: string | null;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const [offset, setOffset] = useState(0);
  const [headSha, setHeadSha] = useState<string | null>(null);
  const [commitSha, setCommitSha] = useState<string | null>(null);
  const historyQuery = useEnvironmentQuery(
    props.visible && props.cwd
      ? reviewEnvironment.history({
          environmentId: props.environmentId,
          input: {
            cwd: props.cwd,
            offset,
            ...(headSha === null || offset === 0 ? {} : { headSha }),
          },
        })
      : null,
  );
  const commitQuery = useEnvironmentQuery(
    props.visible && props.cwd && commitSha
      ? reviewEnvironment.diffPreview({
          environmentId: props.environmentId,
          input: { cwd: props.cwd, commitSha },
        })
      : null,
  );
  const commits = historyQuery.data?.commits ?? [];
  const commitDiff = commitQuery.data?.sources[0]?.diff ?? null;

  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      <View className="flex-1 bg-background pt-14">
        <View className="flex-row items-center justify-between px-4 pb-3">
          <Text className="text-lg font-semibold">{commitSha ? gt`Commit` : gt`History`}</Text>
          <Button
            tone="text"
            label={commitSha ? gt`Back` : gt`Close`}
            onPress={() => {
              if (commitSha) {
                setCommitSha(null);
                return;
              }
              props.onClose();
            }}
          />
        </View>
        <ScrollView className="flex-1 px-4">
          {commitSha ? (
            commitQuery.error ? (
              <Text className="text-sm text-foreground-muted">{commitQuery.error}</Text>
            ) : commitDiff === null ? (
              <Text className="text-sm text-foreground-muted">{gt`Loading commit...`}</Text>
            ) : (
              <Text className="font-mono text-xs">{commitDiff}</Text>
            )
          ) : historyQuery.error ? (
            <Text className="text-sm text-foreground-muted">{historyQuery.error}</Text>
          ) : commits.length === 0 ? (
            <Text className="text-sm text-foreground-muted">
              {historyQuery.isPending ? gt`Loading history...` : gt`No commits found.`}
            </Text>
          ) : (
            commits.map((commit) => (
              <Pressable
                key={commit.sha}
                className="border-b border-border py-3"
                onPress={() => setCommitSha(commit.sha)}
              >
                <Text className="text-sm">{commit.subject}</Text>
                <Text className="text-xs text-foreground-muted">
                  {commit.sha.slice(0, 7)} · {commit.author}
                </Text>
              </Pressable>
            ))
          )}
          {!commitSha ? (
            <View className="flex-row gap-2 py-4">
              {offset > 0 ? (
                <Button
                  tone="secondary"
                  label={gt`Previous`}
                  onPress={() => setOffset(Math.max(0, offset - REVIEW_HISTORY_PAGE_SIZE))}
                />
              ) : null}
              {historyQuery.data?.hasMore ? (
                <Button
                  tone="secondary"
                  label={gt`Next`}
                  onPress={() => {
                    if (historyQuery.data?.headSha) setHeadSha(historyQuery.data.headSha);
                    setOffset(offset + REVIEW_HISTORY_PAGE_SIZE);
                  }}
                />
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
