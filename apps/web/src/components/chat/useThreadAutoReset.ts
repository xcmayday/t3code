import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  evaluateThreadAutoReset,
  latestThreadActivityMs,
  type ThreadAutoResetRule,
} from "@t3tools/client-runtime/thread-auto-reset";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useEffect, useState } from "react";

import { updateClientSettings, useClientSettings } from "~/hooks/useSettings";

import { armFreshSession, useFreshSessionArmed } from "./freshSessionArms";

const dismissedByThread = new Map<string, string>();

export function useThreadAutoReset(input: {
  readonly threadRef: ScopedThreadRef | null;
  readonly latestUserMessageAt: unknown;
  readonly latestRun: {
    readonly id?: string | null;
    readonly completedAt?: unknown;
    readonly startedAt?: unknown;
    readonly requestedAt?: unknown;
  } | null;
  readonly isRunning: boolean;
  readonly freshContextSupported: boolean;
}) {
  const settings = useClientSettings();
  const threadKey = input.threadRef === null ? null : scopedThreadKey(input.threadRef);
  const armed = useFreshSessionArmed(threadKey ?? "");
  const [nowMs, setNowMs] = useState(() => Date.now());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- auto-reset windows are wall-clock based
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const rule = threadKey === null ? undefined : settings.threadAutoResetThreads[threadKey];
  const lastActivityMs = latestThreadActivityMs({
    latestUserMessageAt: input.latestUserMessageAt,
    latestRun: input.latestRun,
  });
  const evaluation = evaluateThreadAutoReset({
    enabled: settings.threadAutoResetEnabled && threadKey !== null,
    rule,
    lastActivityMs,
    latestRunId: input.latestRun?.id ?? null,
    isRunning: input.isRunning,
    freshContextSupported: input.freshContextSupported,
    dismissedPeriodKey: threadKey === null ? null : (dismissedByThread.get(threadKey) ?? null),
    nowMs,
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- due auto-reset arms the existing /clear path
  useEffect(() => {
    if (threadKey === null || evaluation.status !== "due" || armed) return;
    armFreshSession(threadKey);
  }, [armed, evaluation.status, threadKey]);

  return {
    enabled: settings.threadAutoResetEnabled,
    rule,
    evaluation,
    setRule: (next: ThreadAutoResetRule | null) => {
      if (threadKey === null) return;
      const threads = { ...settings.threadAutoResetThreads };
      if (next === null) delete threads[threadKey];
      else threads[threadKey] = next;
      void updateClientSettings({ threadAutoResetThreads: threads });
    },
    dismiss: () => {
      if (threadKey === null || evaluation.periodKey === undefined) return;
      dismissedByThread.set(threadKey, evaluation.periodKey);
    },
  };
}
