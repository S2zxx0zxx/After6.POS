"use client";

import { useI18n } from "@/lib/i18n/context";
import { useRealtimeState } from "@/lib/realtime-status";

/** Reports live-update connectivity, not whether a bill or payment succeeded. */
export function RealtimeBadge() {
  const { t } = useI18n();
  const state = useRealtimeState();
  return (
    <span
      data-realtime-status={state}
      role="status"
      aria-atomic="true"
      className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-foreground"
    >
      <span className="realtime-status-dot" aria-hidden="true" />
      {state === "live" ? t("Live") : state === "offline" ? t("Offline") : t("Connecting…")}
    </span>
  );
}
