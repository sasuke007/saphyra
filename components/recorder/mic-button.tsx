"use client";

import { useEffect, useRef } from "react";
import { Mic, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RecorderStatus } from "@/lib/audio/use-recorder";

const HOLD_MS = 400;

interface MicButtonProps {
  status: RecorderStatus;
  level: number;
  disabled?: boolean;
  onStart: () => void;
  onStop: () => void;
}

/**
 * Mic button supporting BOTH interaction modes:
 *  - Tap to start, tap again to stop (best for long thoughts).
 *  - Press and hold to talk, release to stop.
 *
 * The gesture decision uses a synchronous ref (not React state) so it works even
 * while getUserMedia is still resolving.
 */
export function MicButton({
  status,
  level,
  disabled,
  onStart,
  onStop,
}: MicButtonProps) {
  const isActive = status === "recording" || status === "paused";
  const gestureRef = useRef<"idle" | "recording">("idle");
  const pressRef = useRef<{ downAt: number; startedHere: boolean }>({
    downAt: 0,
    startedHere: false,
  });

  // Keep the gesture machine reconciled with the real recorder state.
  useEffect(() => {
    gestureRef.current = isActive ? "recording" : "idle";
  }, [isActive, status]);

  const handleDown = (e: React.PointerEvent) => {
    e.preventDefault();
    if (disabled) return;
    pressRef.current = { downAt: Date.now(), startedHere: false };
    if (gestureRef.current === "idle") {
      gestureRef.current = "recording";
      pressRef.current.startedHere = true;
      onStart();
    }
  };

  const handleUp = (e: React.PointerEvent) => {
    e.preventDefault();
    if (disabled) return;
    const held = Date.now() - pressRef.current.downAt;
    if (pressRef.current.startedHere) {
      // This press is what started recording.
      if (held >= HOLD_MS) {
        gestureRef.current = "idle";
        onStop(); // hold-to-talk: release stops
      }
      // else: short tap → stay recording in toggle mode
    } else if (gestureRef.current === "recording") {
      // Press began while already recording → tap to stop.
      gestureRef.current = "idle";
      onStop();
    }
  };

  // Scale the button subtly with the mic level while recording.
  const scale = isActive ? 1 + Math.min(level, 1) * 0.12 : 1;

  return (
    <div className="relative flex items-center justify-center">
      {isActive && (
        <span
          className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500/30"
          aria-hidden
        />
      )}
      <button
        type="button"
        disabled={disabled}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        aria-pressed={isActive}
        aria-label={isActive ? "Stop recording" : "Start recording"}
        style={{ transform: `scale(${scale})` }}
        className={cn(
          "relative z-10 flex h-28 w-28 select-none items-center justify-center rounded-full shadow-lg transition-[transform,background-color,box-shadow] duration-100 ease-out touch-none",
          "focus-visible:ring-ring/60 outline-none focus-visible:ring-4",
          disabled && "cursor-not-allowed opacity-50",
          isActive
            ? "bg-red-500 text-white shadow-red-500/30 hover:bg-red-600"
            : "bg-primary text-primary-foreground hover:opacity-90",
        )}
      >
        {isActive ? (
          <Square className="h-9 w-9 fill-current" />
        ) : (
          <Mic className="h-10 w-10" />
        )}
      </button>
    </div>
  );
}
