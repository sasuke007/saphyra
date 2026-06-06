"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

/** Format a Date as the local value a datetime-local input expects. */
function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

interface ScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Receives a UTC ISO string. */
  onConfirm: (iso: string) => void;
  title?: string;
  /** Existing schedule time (ISO) when rescheduling. */
  initialIso?: string;
  confirming?: boolean;
}

export function ScheduleDialog({
  open,
  onOpenChange,
  onConfirm,
  title = "Schedule post",
  initialIso,
  confirming,
}: ScheduleDialogProps) {
  const [value, setValue] = useState(() =>
    toLocalInputValue(
      initialIso ? new Date(initialIso) : new Date(Date.now() + 60 * 60 * 1000),
    ),
  );
  const min = toLocalInputValue(new Date());

  function confirm() {
    if (!value) {
      toast.error("Pick a date and time.");
      return;
    }
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      toast.error("Invalid date.");
      return;
    }
    if (d.getTime() < Date.now()) {
      toast.error("Pick a time in the future.");
      return;
    }
    onConfirm(d.toISOString());
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Stored in UTC; shown in your local time.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="schedule-at">Date &amp; time</Label>
          <input
            id="schedule-at"
            type="datetime-local"
            value={value}
            min={min}
            onChange={(e) => setValue(e.target.value)}
            className="border-input bg-background focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={confirming}>
            {confirming ? "Scheduling…" : "Schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
