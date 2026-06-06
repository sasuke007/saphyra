"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { TweetCard } from "@/components/review/tweet-card";
import { ScheduleDialog } from "@/components/schedule/schedule-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { xLength } from "@/lib/tweets/chars";
import { limitFor, overLimitTweets } from "@/lib/tweets/validate";
import type { RewriteOutput } from "@/lib/providers/llm/rewrite-schema";

type Format = "single" | "thread" | "auto";

export interface ReviewEditorProps {
  draftId: string | null;
  recordingId: string | null;
  topic: { id?: string; name: string };
  transcript: string;
  initialContent: RewriteOutput;
  initialFormat: Format;
  premium: boolean;
  /** In-page flow: go back to the transcript stage. */
  onBack?: () => void;
  /** In-page flow: reset everything to record a new thought. */
  onStartOver?: () => void;
  /** Standalone page: where the back arrow links. */
  backHref?: string;
}

export function ReviewEditor(props: ReviewEditorProps) {
  const router = useRouter();
  const {
    draftId,
    recordingId,
    topic,
    transcript,
    initialContent,
    initialFormat,
    premium,
    onBack,
    onStartOver,
    backHref,
  } = props;

  const [content, setContent] = useState<RewriteOutput>(initialContent);
  const [format, setFormat] = useState<Format>(initialFormat);
  const [steeringNote, setSteeringNote] = useState("");
  const [busy, setBusy] = useState<
    null | "regenerate" | "save" | "publish"
  >(null);
  const [dirty, setDirty] = useState(false);
  const [published, setPublished] = useState<{ url?: string } | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  const limit = limitFor(premium);
  const hasThread = content.thread.length > 0;
  const offenders = useMemo(
    () => overLimitTweets(content, premium),
    [content, premium],
  );

  function mutate(next: RewriteOutput) {
    setContent(next);
    setDirty(true);
  }

  const setMain = (t: string) => mutate({ ...content, main_post: t });
  const setThreadAt = (i: number, t: string) =>
    mutate({
      ...content,
      thread: content.thread.map((x, j) => (j === i ? t : x)),
    });
  const removeThreadAt = (i: number) =>
    mutate({ ...content, thread: content.thread.filter((_, j) => j !== i) });
  const addThread = () => mutate({ ...content, thread: [...content.thread, ""] });
  const setLinkReply = (t: string) => mutate({ ...content, link_reply: t });
  const moveThread = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= content.thread.length) return;
    const next = [...content.thread];
    [next[i], next[j]] = [next[j], next[i]];
    mutate({ ...content, thread: next });
  };

  async function save(): Promise<boolean> {
    if (!draftId) {
      toast.error("This draft isn't saved (no database). Copy it instead.");
      return false;
    }
    setBusy("save");
    try {
      const res = await fetch(`/api/drafts/${draftId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contentJson: content, format }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save.");
      setDirty(false);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function regenerate() {
    setBusy("regenerate");
    try {
      const res = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          transcript,
          topicId: topic.id,
          topicName: topic.name,
          format,
          steeringNote: steeringNote.trim() || null,
          recordingId,
          draftId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Rewrite failed.");
      setContent(data.draft as RewriteOutput);
      setDirty(false);
      if (data.overLimit?.length) {
        toast.warning("Some tweets are over the limit — tighten them.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Rewrite failed.");
    } finally {
      setBusy(null);
    }
  }

  async function postNow() {
    if (offenders.length) {
      toast.error("Some tweets are over the limit. Tighten them first.");
      return;
    }
    if (!draftId) {
      toast.error("This draft isn't saved (no database). Copy it instead.");
      return;
    }
    if (dirty) {
      const ok = await save();
      if (!ok) return;
    }
    setBusy("publish");
    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draftId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publish failed.");
      setPublished({ url: data.outcome?.publicUrl });
      toast.success("Posted to X");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Publish failed.");
    } finally {
      setBusy(null);
    }
  }

  async function doSchedule(iso: string) {
    if (offenders.length) {
      toast.error("Some tweets are over the limit. Tighten them first.");
      return;
    }
    if (!draftId) {
      toast.error("This draft isn't saved (no database).");
      return;
    }
    setScheduling(true);
    try {
      if (dirty) {
        const ok = await save();
        if (!ok) return;
      }
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draftId, scheduledAt: iso }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't schedule.");
      setScheduleOpen(false);
      toast.success(
        `Scheduled for ${new Date(iso).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        })}`,
      );
      router.push("/queue");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't schedule.");
    } finally {
      setScheduling(false);
    }
  }

  async function discard() {
    if (draftId) {
      try {
        await fetch(`/api/drafts/${draftId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: "discarded" }),
        });
      } catch {
        // best-effort
      }
    }
    if (onStartOver) onStartOver();
    else if (backHref) router.push(backHref);
  }

  function buildFullText(): string {
    const parts = [content.main_post, ...content.thread];
    if (content.link_reply) parts.push(content.link_reply);
    return parts.filter(Boolean).join("\n\n");
  }

  async function copy(text: string, label = "Copied") {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("Couldn't copy.");
    }
  }

  if (published) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <CheckCircle2 className="h-12 w-12 text-green-500" />
        <h2 className="text-xl font-semibold">Posted to X</h2>
        {published.url && (
          <a
            href={published.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary inline-flex items-center gap-1 text-sm underline"
          >
            View post <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <div className="mt-2 flex gap-2">
          {onStartOver && (
            <Button onClick={onStartOver}>Record another</Button>
          )}
          {backHref && (
            <Button variant="outline" render={<Link href={backHref}>Done</Link>} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        {onBack ? (
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
        ) : backHref ? (
          <Button
            variant="ghost"
            size="icon"
            render={
              <Link href={backHref} aria-label="Back">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            }
          />
        ) : null}
        <h2 className="text-lg font-semibold">Review</h2>
        <span className="text-muted-foreground ml-auto text-sm">
          {topic.name}
        </span>
      </div>

      {content.notes_to_author && (
        <p className="text-muted-foreground bg-muted/50 rounded-lg px-3 py-2 text-sm">
          {content.notes_to_author}
        </p>
      )}

      <div className="flex flex-col gap-3">
        <TweetCard
          text={content.main_post}
          charCount={xLength(content.main_post)}
          limit={limit}
          position={hasThread ? `1/${content.thread.length + 1}` : undefined}
          onChange={setMain}
          onCopy={() => copy(content.main_post, "Tweet copied")}
        />

        {content.thread.map((t, i) => (
          <TweetCard
            key={i}
            text={t}
            charCount={xLength(t)}
            limit={limit}
            position={`${i + 2}/${content.thread.length + 1}`}
            onChange={(text) => setThreadAt(i, text)}
            onRemove={() => removeThreadAt(i)}
            onCopy={() => copy(t, "Tweet copied")}
            onMoveUp={i > 0 ? () => moveThread(i, -1) : undefined}
            onMoveDown={
              i < content.thread.length - 1
                ? () => moveThread(i, 1)
                : undefined
            }
          />
        ))}

        {content.link_reply !== null && (
          <TweetCard
            text={content.link_reply}
            charCount={xLength(content.link_reply)}
            limit={limit}
            isLinkReply
            onChange={setLinkReply}
            onCopy={() => copy(content.link_reply ?? "", "Link reply copied")}
          />
        )}

        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={addThread}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Add tweet
        </Button>
      </div>

      {content.suggested_hashtags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {content.suggested_hashtags.map((h) => (
            <span
              key={h}
              className="bg-secondary text-secondary-foreground rounded-full px-2 py-0.5 text-xs"
            >
              {h.startsWith("#") ? h : `#${h}`}
            </span>
          ))}
        </div>
      )}

      <div className="bg-card mt-2 space-y-3 rounded-xl border p-4">
        <div className="flex items-center justify-between">
          <label className="text-muted-foreground text-xs font-medium">
            Steer the rewrite
          </label>
          <Select
            value={format}
            onValueChange={(v) => v && setFormat(v as Format)}
          >
            <SelectTrigger className="h-7 w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto</SelectItem>
              <SelectItem value="single">Single</SelectItem>
              <SelectItem value="thread">Thread</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <input
            value={steeringNote}
            onChange={(e) => setSteeringNote(e.target.value)}
            placeholder="e.g. shorter · less hype · make it a thread"
            className="border-input bg-background focus-visible:ring-ring/50 h-9 flex-1 rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !busy) regenerate();
            }}
          />
          <Button
            variant="secondary"
            onClick={regenerate}
            disabled={busy !== null}
          >
            {busy === "regenerate" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span className="ml-1.5">Regenerate</span>
          </Button>
        </div>
      </div>

      {offenders.length > 0 && (
        <p className="text-destructive text-sm">
          {offenders.length} tweet{offenders.length > 1 ? "s are" : " is"} over{" "}
          {limit} characters. Tighten before posting.
        </p>
      )}

      <div className="bg-background/90 sticky bottom-0 -mx-4 flex items-center gap-2 border-t px-4 py-3 backdrop-blur">
        <Button
          variant="ghost"
          size="icon"
          onClick={discard}
          aria-label="Discard"
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => copy(buildFullText(), "Post copied")}
          aria-label="Copy post"
          className="text-muted-foreground"
        >
          <Copy className="h-4 w-4" />
        </Button>
        {dirty && (
          <Button
            variant="ghost"
            size="icon"
            onClick={save}
            disabled={busy !== null}
            aria-label="Save"
            className="text-muted-foreground"
          >
            {busy === "save" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
          </Button>
        )}
        <Button
          variant="outline"
          className="flex-1"
          onClick={() => setScheduleOpen(true)}
          disabled={busy !== null || offenders.length > 0}
        >
          <CalendarClock className="mr-1.5 h-4 w-4" /> Schedule
        </Button>
        <Button
          className="flex-1"
          onClick={postNow}
          disabled={busy !== null || offenders.length > 0}
        >
          {busy === "publish" ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Send className="mr-2 h-4 w-4" />
          )}
          Post now
        </Button>
      </div>

      <ScheduleDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        onConfirm={doSchedule}
        confirming={scheduling}
      />
    </div>
  );
}
