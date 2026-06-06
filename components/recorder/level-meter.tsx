"use client";

import { cn } from "@/lib/utils";

const BAR_COUNT = 27;

/** Bell-shaped weights so the middle bars are tallest (waveform feel). */
const WEIGHTS = Array.from({ length: BAR_COUNT }, (_, i) => {
  const x = (i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2); // -1..1
  return 0.35 + 0.65 * Math.cos((x * Math.PI) / 2);
});

interface LevelMeterProps {
  level: number; // 0..1
  active: boolean;
  className?: string;
}

export function LevelMeter({ level, active, className }: LevelMeterProps) {
  return (
    <div
      className={cn(
        "flex h-12 items-center justify-center gap-[3px]",
        className,
      )}
      aria-hidden
    >
      {WEIGHTS.map((w, i) => {
        const h = active ? Math.max(0.08, Math.min(1, level * w * 1.6)) : 0.08;
        return (
          <span
            key={i}
            className={cn(
              "w-[3px] rounded-full transition-[height,background-color] duration-75",
              active ? "bg-red-500" : "bg-muted-foreground/30",
            )}
            style={{ height: `${h * 100}%` }}
          />
        );
      })}
    </div>
  );
}
