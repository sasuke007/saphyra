"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Keyboard,
  Loader2,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import { useRecorder } from "@/lib/audio/use-recorder";
import { MicButton } from "@/components/recorder/mic-button";
import { LevelMeter } from "@/components/recorder/level-meter";
import { ReviewEditor } from "@/components/review/review-editor";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration } from "@/lib/format";
import {
  listPendingRecordings,
  removePendingRecording,
  savePendingRecording,
} from "@/lib/offline/draft-cache";
import type { RewriteOutput } from "@/lib/providers/llm/rewrite-schema";
import { CloudUpload } from "lucide-react";

export interface TopicOption {
  id?: string;
  name: string;
  toneHint: string | null;
  styleExamples: string[];
}

type Stage = "record" | "transcribing" | "transcript" | "rewriting" | "review";
type Format = "single" | "thread" | "auto";

const FORMATS: { value: Format; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "single", label: "Single" },
  { value: "thread", label: "Thread" },
];

export function RecordExperience({
  topics,
  premium,
}: {
  topics: TopicOption[];
  premium: boolean;
}) {
  const rec = useRecorder();
  const [stage, setStage] = useState<Stage>("record");
  const [topicName, setTopicName] = useState(topics[0]?.name ?? "");
  const [format, setFormat] = useState<Format>("auto");
  const [transcript, setTranscript] = useState("");
  const [draft, setDraft] = useState<RewriteOutput | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [reviewVersion, setReviewVersion] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const transcribedFor = useRef<string | null>(null);
  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;

  const topic = topics.find((t) => t.name === topicName) ?? topics[0];

  useEffect(() => {
    if (rec.result && transcribedFor.current !== rec.result.url) {
      transcribedFor.current = rec.result.url;
      void transcribe(rec.result.blob);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.result]);

  useEffect(() => {
    if (rec.error) toast.error(rec.error);
  }, [rec.error]);

  // Offline: surface saved recordings and flush them when we come back online.
  useEffect(() => {
    void refreshPending();
    const onOnline = () => {
      if (stageRef.current === "record") void flushPending();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshPending() {
    try {
      setPendingCount((await listPendingRecordings()).length);
    } catch {
      /* ignore */
    }
  }

  async function requestTranscript(blob: Blob): Promise<string> {
    const res = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "content-type": blob.type || "application/octet-stream" },
      body: blob,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Transcription failed.");
    return data.transcript ?? "";
  }

  async function transcribe(blob: Blob) {
    setStage("transcribing");
    try {
      const t = await requestTranscript(blob);
      setTranscript(t);
      setStage("transcript");
      if (!t) {
        toast.message("No speech detected — record again or type your thought.");
      }
    } catch (e) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        try {
          await savePendingRecording({
            blob,
            mimeType: blob.type || "audio/webm",
            topicName: topic?.name ?? topicName,
          });
          await refreshPending();
          rec.reset();
          transcribedFor.current = null;
          setStage("record");
          toast.message(
            "You're offline — recording saved. It'll transcribe when you reconnect.",
          );
        } catch {
          toast.error("Couldn't save the offline recording.");
          setStage("transcript");
        }
      } else {
        toast.error(e instanceof Error ? e.message : "Transcription failed.");
        setStage("transcript");
      }
    }
  }

  async function flushPending() {
    let items;
    try {
      items = await listPendingRecordings();
    } catch {
      return;
    }
    if (!items.length) return;
    const item = items[0];
    setStage("transcribing");
    try {
      const t = await requestTranscript(item.blob);
      await removePendingRecording(item.id);
      await refreshPending();
      if (topics.some((tp) => tp.name === item.topicName)) {
        setTopicName(item.topicName);
      }
      setTranscript(t);
      setStage("transcript");
      toast.success("Transcribed your saved recording.");
    } catch {
      setStage("record");
    }
  }

  async function rewrite() {
    if (!transcript.trim()) {
      toast.error("Add a thought first.");
      return;
    }
    setStage("rewriting");
    try {
      const res = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          transcript,
          topicId: topic?.id,
          topicName: topic?.name ?? "General",
          toneHint: topic?.toneHint ?? null,
          styleExamples: topic?.styleExamples ?? [],
          format,
          recordingId,
          draftId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Rewrite failed.");
      setDraft(data.draft as RewriteOutput);
      if (data.recordingId) setRecordingId(data.recordingId);
      if (data.draftId) setDraftId(data.draftId);
      setReviewVersion((v) => v + 1);
      setStage("review");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Rewrite failed.");
      setStage("transcript");
    }
  }

  function startOver() {
    rec.reset();
    transcribedFor.current = null;
    setTranscript("");
    setDraft(null);
    setRecordingId(null);
    setDraftId(null);
    setStage("record");
  }

  const topicSelect = (
    <Select
      value={topicName}
      onValueChange={(v) => setTopicName(v ?? topics[0]?.name ?? "")}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder="Pick a topic" />
      </SelectTrigger>
      <SelectContent>
        {topics.map((t) => (
          <SelectItem key={t.name} value={t.name}>
            {t.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const formatSelect = (
    <Select value={format} onValueChange={(v) => v && setFormat(v as Format)}>
      <SelectTrigger className="w-[110px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FORMATS.map((f) => (
          <SelectItem key={f.value} value={f.value}>
            {f.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  // ── Record / transcribing ─────────────────────────────────────────────────
  if (stage === "record" || stage === "transcribing") {
    const transcribing = stage === "transcribing";
    return (
      <div className="flex flex-col gap-8">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div className="space-y-1">
            <label className="text-muted-foreground text-xs font-medium">
              Topic
            </label>
            {topicSelect}
          </div>
          <div className="space-y-1">
            <label className="text-muted-foreground text-xs font-medium">
              Format
            </label>
            {formatSelect}
          </div>
        </div>

        {pendingCount > 0 && (
          <div className="border-input bg-muted/40 flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
            <CloudUpload className="text-muted-foreground h-4 w-4 shrink-0" />
            <span className="flex-1">
              {pendingCount} recording{pendingCount > 1 ? "s" : ""} saved offline
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void flushPending()}
            >
              Transcribe
            </Button>
          </div>
        )}

        <div className="flex flex-col items-center gap-6 py-8">
          <LevelMeter
            level={rec.level}
            active={rec.status === "recording"}
            className="w-full max-w-xs"
          />

          <div className="font-mono text-3xl tabular-nums">
            {formatDuration(rec.elapsedMs)}
          </div>

          {transcribing ? (
            <div className="text-muted-foreground flex h-28 items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              Transcribing…
            </div>
          ) : (
            <MicButton
              status={rec.status}
              level={rec.level}
              disabled={!rec.isSupported}
              onStart={rec.start}
              onStop={rec.stop}
            />
          )}

          {!transcribing && (
            <p className="text-muted-foreground text-sm">
              {rec.status === "idle" && "Tap to record · hold to talk"}
              {rec.status === "recording" && "Recording… tap to stop"}
              {rec.status === "paused" && "Paused"}
            </p>
          )}

          {!transcribing &&
            (rec.status === "recording" || rec.status === "paused") && (
              <div className="flex gap-2">
                {rec.status === "recording" ? (
                  <Button variant="outline" size="sm" onClick={rec.pause}>
                    <Pause className="mr-1.5 h-4 w-4" /> Pause
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={rec.resume}>
                    <Play className="mr-1.5 h-4 w-4" /> Resume
                  </Button>
                )}
              </div>
            )}
        </div>

        {!transcribing && rec.status === "idle" && (
          <div className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setStage("transcript")}
            >
              <Keyboard className="mr-1.5 h-4 w-4" /> Type instead
            </Button>
          </div>
        )}

        {!rec.isSupported && (
          <p className="text-destructive text-center text-sm">
            Recording isn&apos;t supported here. Use &quot;Type instead&quot; or
            try a different browser.
          </p>
        )}
      </div>
    );
  }

  // ── Transcript / rewriting ────────────────────────────────────────────────
  if (stage === "transcript" || stage === "rewriting") {
    const rewriting = stage === "rewriting";
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={startOver}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="grid flex-1 grid-cols-[1fr_auto] gap-2">
            {topicSelect}
            {formatSelect}
          </div>
        </div>

        {rec.result && (
          <audio
            controls
            src={rec.result.url}
            className="w-full"
            preload="metadata"
          />
        )}

        <div className="space-y-1.5">
          <label className="text-muted-foreground text-xs font-medium">
            Transcript — edit any misheard terms before rewriting
          </label>
          <Textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Speak or type your raw thought here…"
            className="min-h-40 text-[15px] leading-relaxed"
            disabled={rewriting}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" onClick={startOver} disabled={rewriting}>
            Re-record
          </Button>
          <Button onClick={rewrite} disabled={rewriting}>
            {rewriting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Rewriting…
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" /> Rewrite in my voice
              </>
            )}
          </Button>
        </div>
      </div>
    );
  }

  // ── Review ────────────────────────────────────────────────────────────────
  if (!draft) return null;
  return (
    <ReviewEditor
      key={reviewVersion}
      draftId={draftId}
      recordingId={recordingId}
      topic={{ id: topic?.id, name: topic?.name ?? "General" }}
      transcript={transcript}
      initialContent={draft}
      initialFormat={format}
      premium={premium}
      onBack={() => setStage("transcript")}
      onStartOver={startOver}
    />
  );
}
