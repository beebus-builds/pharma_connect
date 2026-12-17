"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";

/**
 * SPECS 7A: live "x left" for a confirmed hold. Ticks every 30 s — a pickup
 * window is hours long, so minute granularity is plenty and list views stay
 * cheap. Renders the expired badge once the window closes; the lazy sweep
 * persists the transition on the next fetch.
 */
export function HoldCountdown({
  expiresAt,
  className,
}: {
  expiresAt: string;
  className?: string;
}) {
  const { t } = useLocale();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const end = new Date(expiresAt).getTime();
  const diff = end - now;
  if (!Number.isFinite(end) || diff <= 0) {
    return <span className={className}>{t("badge.holdExpired")}</span>;
  }

  const totalMinutes = Math.floor(diff / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const time = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

  return (
    <span className={`tabular ${className ?? ""}`}>
      {t("hold.timeLeft", { time })}
    </span>
  );
}