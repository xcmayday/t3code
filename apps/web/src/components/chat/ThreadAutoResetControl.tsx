import { useGT } from "gt-react";
import { ClockIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { useClientSettings } from "~/hooks/useSettings";

import type { useThreadAutoReset } from "./useThreadAutoReset";

export function ThreadAutoResetControl(props: {
  readonly autoReset: ReturnType<typeof useThreadAutoReset>;
}) {
  const gt = useGT();
  const settings = useClientSettings();
  if (!props.autoReset.enabled) return null;
  const rule = props.autoReset.rule;
  return (
    <Button
      type="button"
      size="icon-sm"
      variant={rule ? "secondary" : "ghost"}
      aria-label={gt`Auto-reset thread context`}
      title={
        rule
          ? rule.mode === "daily"
            ? gt`Auto-reset daily at ${{ hour: rule.dailyHour }}:00`
            : gt`Auto-reset after ${{ hours: rule.idleHours }} idle hours`
          : gt`Turn on auto-reset for this thread`
      }
      onClick={() => {
        if (rule) {
          props.autoReset.setRule(null);
          return;
        }
        props.autoReset.setRule({
          mode: settings.threadAutoResetDefaultMode,
          dailyHour: settings.threadAutoResetDefaultDailyHour,
          idleHours: settings.threadAutoResetDefaultIdleHours,
        });
      }}
    >
      <ClockIcon className="size-3.5" />
    </Button>
  );
}
