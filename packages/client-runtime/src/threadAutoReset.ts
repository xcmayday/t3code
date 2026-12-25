import * as DateTime from "effect/DateTime";

export type ThreadAutoResetMode = "daily" | "idle";

export interface ThreadAutoResetRule {
  readonly mode: ThreadAutoResetMode;
  readonly dailyHour: number;
  readonly idleHours: number;
}

export type ThreadAutoResetStatus =
  | "disabled"
  | "unsupported"
  | "no-activity"
  | "running"
  | "fresh"
  | "due"
  | "dismissed";

export interface ThreadAutoResetEvaluation {
  readonly status: ThreadAutoResetStatus;
  readonly periodKey?: string;
  readonly nextResetAtMs?: number;
}

function localDateAtHour(nowMs: number, hour: number, dayOffset: number) {
  const date = DateTime.toDate(DateTime.makeUnsafe(nowMs));
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, 0, 0, 0);
  return date;
}

export function resolveDailyResetWindow(nowMs: number, dailyHour: number) {
  const hour = Number.isInteger(dailyHour) && dailyHour >= 0 && dailyHour <= 23 ? dailyHour : 4;
  const todayBoundary = localDateAtHour(nowMs, hour, 0);
  const boundary =
    todayBoundary.getTime() <= nowMs ? todayBoundary : localDateAtHour(nowMs, hour, -1);
  const nextBoundary = localDateAtHour(boundary.getTime(), hour, 1);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    boundaryMs: boundary.getTime(),
    nextBoundaryMs: nextBoundary.getTime(),
    periodKey: `daily:${boundary.getFullYear()}-${pad(boundary.getMonth() + 1)}-${pad(boundary.getDate())}@${pad(boundary.getHours())}`,
  };
}

export function evaluateThreadAutoReset(input: {
  readonly enabled: boolean;
  readonly rule: ThreadAutoResetRule | undefined;
  readonly lastActivityMs: number | null;
  readonly latestRunId: string | null;
  readonly isRunning: boolean;
  readonly freshContextSupported: boolean;
  readonly dismissedPeriodKey: string | null;
  readonly nowMs: number;
}): ThreadAutoResetEvaluation {
  if (!input.enabled || input.rule === undefined) return { status: "disabled" };
  if (!input.freshContextSupported) return { status: "unsupported" };
  if (input.lastActivityMs === null) return { status: "no-activity" };
  if (input.isRunning) return { status: "running" };

  if (input.rule.mode === "daily") {
    const window = resolveDailyResetWindow(input.nowMs, input.rule.dailyHour);
    if (input.lastActivityMs < window.boundaryMs) {
      return {
        status: input.dismissedPeriodKey === window.periodKey ? "dismissed" : "due",
        periodKey: window.periodKey,
        nextResetAtMs: window.nextBoundaryMs,
      };
    }
    return { status: "fresh", nextResetAtMs: window.nextBoundaryMs };
  }

  const thresholdMs = input.lastActivityMs + input.rule.idleHours * 3_600_000;
  const periodKey = `idle:${input.latestRunId ?? String(input.lastActivityMs)}`;
  if (input.nowMs >= thresholdMs) {
    return {
      status: input.dismissedPeriodKey === periodKey ? "dismissed" : "due",
      periodKey,
    };
  }
  return { status: "fresh", nextResetAtMs: thresholdMs };
}

function timestampMs(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === "object" && "epochMillis" in value) {
    const epochMillis = (value as { epochMillis: unknown }).epochMillis;
    return typeof epochMillis === "number" && Number.isFinite(epochMillis) ? epochMillis : null;
  }
  return null;
}

export function latestThreadActivityMs(input: {
  readonly latestUserMessageAt?: unknown;
  readonly latestRun?: {
    readonly completedAt?: unknown;
    readonly startedAt?: unknown;
    readonly requestedAt?: unknown;
  } | null;
}): number | null {
  return (
    timestampMs(input.latestRun?.completedAt) ??
    timestampMs(input.latestRun?.startedAt) ??
    timestampMs(input.latestRun?.requestedAt) ??
    timestampMs(input.latestUserMessageAt)
  );
}
