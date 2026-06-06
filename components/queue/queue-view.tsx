"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarClock,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScheduleDialog } from "@/components/schedule/schedule-dialog";
import { cn } from "@/lib/utils";
import type { ScheduledPostDTO } from "@/lib/scheduler/data";

const STATUS_STYLES: Record<string, string> = {
  scheduled: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  publishing: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  posted: "bg-green-500/15 text-green-600 dark:text-green-400",
  failed: "bg-destructive/15 text-destructive",
  canceled: "bg-muted text-muted-foreground",
};

function fmt(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function QueueView({
  initialPosts,
}: {
  initialPosts: ScheduledPostDTO[];
}) {
  const router = useRouter();
  const [posts, setPosts] = useState(initialPosts);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reschedule, setReschedule] = useState<ScheduledPostDTO | null>(null);

  function patchLocal(id: string, patch: Partial<ScheduledPostDTO>) {
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function cancel(p: ScheduledPostDTO) {
    if (!confirm("Cancel this scheduled post?")) return;
    setBusyId(p.id);
    try {
      const res = await fetch(`/api/schedule/${p.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't cancel.");
      patchLocal(p.id, { status: "canceled" });
      toast.success("Canceled");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't cancel.");
    } finally {
      setBusyId(null);
    }
  }

  async function retry(p: ScheduledPostDTO) {
    setBusyId(p.id);
    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scheduledPostId: p.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publish failed.");
      patchLocal(p.id, { status: data.outcome?.status ?? "posted", error: null });
      toast.success("Posted to X");
      router.refresh();
    } catch (e) {
      patchLocal(p.id, { status: "failed" });
      toast.error(e instanceof Error ? e.message : "Publish failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(p: ScheduledPostDTO) {
    if (!confirm("Remove this post from the queue?")) return;
    setBusyId(p.id);
    try {
      const res = await fetch(`/api/schedule/${p.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't remove.");
      setPosts((prev) => prev.filter((x) => x.id !== p.id));
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't remove.");
    } finally {
      setBusyId(null);
    }
  }

  async function doReschedule(iso: string) {
    if (!reschedule) return;
    setBusyId(reschedule.id);
    try {
      const res = await fetch(`/api/schedule/${reschedule.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scheduledAt: iso }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't reschedule.");
      patchLocal(reschedule.id, { scheduledAtUtc: iso });
      toast.success("Rescheduled");
      setReschedule(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't reschedule.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold">Queue</h1>
        <p className="text-muted-foreground text-sm">
          Scheduled, posted, and failed posts.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {posts.map((p) => {
          const busy = busyId === p.id;
          return (
            <div key={p.id} className="bg-card rounded-xl border p-4">
              <div className="mb-2 flex items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium capitalize",
                    STATUS_STYLES[p.status] ?? "bg-muted",
                  )}
                >
                  {p.status}
                </span>
                <span className="text-muted-foreground text-xs">
                  {p.topicName}
                </span>
                {p.tweetCount > 1 && (
                  <span className="text-muted-foreground text-xs">
                    · {p.tweetCount} tweets
                  </span>
                )}
                <span className="text-muted-foreground ml-auto inline-flex items-center gap-1 text-xs">
                  <CalendarClock className="h-3 w-3" />
                  {fmt(p.scheduledAtUtc)}
                </span>
              </div>

              <p className="line-clamp-2 text-[15px] leading-snug">
                {p.preview || "(empty)"}
              </p>

              {p.status === "failed" && p.error && (
                <p className="text-destructive mt-1.5 line-clamp-2 text-xs">
                  {p.error}
                </p>
              )}

              <div className="mt-3 flex items-center gap-1">
                {p.status === "scheduled" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setReschedule(p)}
                      disabled={busy}
                    >
                      <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
                      Reschedule
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => cancel(p)}
                      disabled={busy}
                    >
                      <X className="mr-1.5 h-3.5 w-3.5" />
                      Cancel
                    </Button>
                  </>
                )}
                {p.status === "failed" && (
                  <>
                    <Button size="sm" onClick={() => retry(p)} disabled={busy}>
                      {busy ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Retry
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      render={
                        <Link href={`/review/${p.draftId}`}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Edit
                        </Link>
                      }
                    />
                  </>
                )}
                {(p.status === "canceled" || p.status === "posted") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    render={
                      <Link href={`/review/${p.draftId}`}>
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        {p.status === "posted" ? "View draft" : "Edit"}
                      </Link>
                    }
                  />
                )}
                {p.status !== "scheduled" && p.status !== "publishing" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive ml-auto"
                    onClick={() => remove(p)}
                    disabled={busy}
                    aria-label="Remove from queue"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}

        {posts.length === 0 && (
          <p className="text-muted-foreground py-12 text-center text-sm">
            Nothing scheduled yet. Record a thought and schedule it.
          </p>
        )}
      </div>

      {reschedule && (
        <ScheduleDialog
          key={reschedule.id}
          open={!!reschedule}
          onOpenChange={(o) => !o && setReschedule(null)}
          onConfirm={doReschedule}
          title="Reschedule post"
          initialIso={reschedule.scheduledAtUtc}
          confirming={busyId === reschedule.id}
        />
      )}
    </div>
  );
}
