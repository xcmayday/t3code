import {
  evaluateThreadAutoReset,
  latestThreadActivityMs,
} from "@t3tools/client-runtime/thread-auto-reset";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useAtomValue } from "@effect/atom-react";
import { useEffect, useState } from "react";

import { freshSessionAtom, setFreshSessionPending } from "../../state/composerDrafts.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { preferencesAtom } from "../../state/preferences.ts";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/shell";
import { environmentThreadShells } from "../../state/threads.ts";

export function useThreadAutoReset(threadRef: ScopedThreadRef, composerKey: string) {
  const enabled = useAtomValue(preferencesAtom, (prefs) => prefs.threadAutoResetEnabled);
  const shell = useAtomValue(environmentThreadShells.threadShellAtom(threadRef));
  const presentation = useAtomValue(
    environmentPresentations.presentationAtom(threadRef.environmentId),
  );
  const armed = useAtomValue(freshSessionAtom(composerKey));
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const evaluation = evaluateThreadAutoReset({
    enabled,
    rule: enabled ? { mode: "daily", dailyHour: 4, idleHours: 12 } : undefined,
    lastActivityMs: latestThreadActivityMs({
      latestUserMessageAt: shell?.latestUserMessageAt,
      latestRun: shell?.latestRun ?? null,
    }),
    latestRunId: shell?.latestRun?.runId ?? null,
    isRunning: threadRuntimeIsActive(shell?.runtime),
    freshContextSupported:
      presentation?.serverConfig?.environment.capabilities.freshContext === true,
    dismissedPeriodKey: null,
    nowMs,
  });

  useEffect(() => {
    if (evaluation.status !== "due" || armed) return;
    setFreshSessionPending(composerKey, true);
  }, [armed, composerKey, evaluation.status]);
}
