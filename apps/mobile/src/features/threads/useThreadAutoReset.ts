import {
  evaluateThreadAutoReset,
  latestThreadActivityMs,
} from "@t3tools/client-runtime/thread-auto-reset";
import { useAtomValue } from "@effect/atom-react";
import { useEffect, useState } from "react";

import { mobilePreferencesAtom } from "../../state/preferences";
import { setFreshSessionPending, useComposerDraftSettings } from "../../state/use-composer-drafts";
import * as AsyncResult from "effect/reactivity/AsyncResult";

export function useThreadAutoReset(input: {
  readonly threadKey: string;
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
  const preferences = useAtomValue(mobilePreferencesAtom);
  const enabled =
    AsyncResult.isSuccess(preferences) && preferences.value.threadAutoResetEnabled === true;
  const armed = useComposerDraftSettings(input.threadKey).freshContext === true;
  const [nowMs, setNowMs] = useState(() => Date.now());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- auto-reset windows are wall-clock based
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const evaluation = evaluateThreadAutoReset({
    enabled,
    rule: enabled ? { mode: "daily", dailyHour: 4, idleHours: 12 } : undefined,
    lastActivityMs: latestThreadActivityMs({
      latestUserMessageAt: input.latestUserMessageAt,
      latestRun: input.latestRun,
    }),
    latestRunId: input.latestRun?.id ?? null,
    isRunning: input.isRunning,
    freshContextSupported: input.freshContextSupported,
    dismissedPeriodKey: null,
    nowMs,
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- due auto-reset arms the existing /clear path
  useEffect(() => {
    if (evaluation.status !== "due" || armed) return;
    setFreshSessionPending(input.threadKey, true);
  }, [armed, evaluation.status, input.threadKey]);
}
