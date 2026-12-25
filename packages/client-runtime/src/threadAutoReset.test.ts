import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { evaluateThreadAutoReset, resolveDailyResetWindow } from "./threadAutoReset.ts";

describe("threadAutoReset", () => {
  it("marks a daily rule due after the local boundary", () => {
    const nowDate = DateTime.toDate(DateTime.makeUnsafe("2026-12-25T05:00:00"));
    nowDate.setFullYear(2026, 11, 25);
    nowDate.setHours(5, 0, 0, 0);
    const now = nowDate.getTime();
    const window = resolveDailyResetWindow(now, 4);
    const result = evaluateThreadAutoReset({
      enabled: true,
      rule: { mode: "daily", dailyHour: 4, idleHours: 12 },
      lastActivityMs: window.boundaryMs - 1,
      latestRunId: "run-1",
      isRunning: false,
      freshContextSupported: true,
      dismissedPeriodKey: null,
      nowMs: now,
    });
    expect(result.status).toBe("due");
  });

  it("waits while a run is active", () => {
    const result = evaluateThreadAutoReset({
      enabled: true,
      rule: { mode: "idle", dailyHour: 4, idleHours: 1 },
      lastActivityMs: 0,
      latestRunId: "run-1",
      isRunning: true,
      freshContextSupported: true,
      dismissedPeriodKey: null,
      nowMs: 10_000_000,
    });
    expect(result.status).toBe("running");
  });
});
