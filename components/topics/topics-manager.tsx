"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface TopicDTO {
  id: string;
  name: string;
  toneHint: string | null;
  styles: { id: string; text: string }[];
  recordings: number;
}

const MAX_SAMPLES = 5;

export function TopicsManager({
  initialTopics,
}: {
  initialTopics: TopicDTO[];
}) {
  const router = useRouter();
  const [topics, setTopics] = useState<TopicDTO[]>(initialTopics);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TopicDTO | null>(null);
  const [name, setName] = useState("");
  const [toneHint, setToneHint] = useState("");
  const [samples, setSamples] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  function openCreate() {
    setEditing(null);
    setName("");
    setToneHint("");
    setSamples([]);
    setOpen(true);
  }

  function openEdit(t: TopicDTO) {
    setEditing(t);
    setName(t.name);
    setToneHint(t.toneHint ?? "");
    setSamples(t.styles.map((s) => s.text));
    setOpen(true);
  }

  async function save() {
    if (!name.trim()) {
      toast.error("Give the topic a name.");
      return;
    }
    setSaving(true);
    const payload = {
      name: name.trim(),
      toneHint: toneHint.trim() || null,
      styleExamples: samples.map((s) => s.trim()).filter(Boolean),
    };
    try {
      const res = await fetch(
        editing ? `/api/topics/${editing.id}` : "/api/topics",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save topic.");
      const saved = data.topic as {
        id: string;
        name: string;
        toneHint: string | null;
        styles: { id: string; text: string }[];
        _count?: { recordings: number };
      };
      const dto: TopicDTO = {
        id: saved.id,
        name: saved.name,
        toneHint: saved.toneHint,
        styles: saved.styles,
        recordings: saved._count?.recordings ?? editing?.recordings ?? 0,
      };
      setTopics((prev) =>
        editing
          ? prev.map((t) => (t.id === dto.id ? dto : t))
          : [...prev, dto],
      );
      setOpen(false);
      toast.success(editing ? "Topic updated" : "Topic created");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save topic.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(t: TopicDTO) {
    if (!confirm(`Delete "${t.name}"? This can't be undone.`)) return;
    try {
      const res = await fetch(`/api/topics/${t.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't delete topic.");
      setTopics((prev) => prev.filter((x) => x.id !== t.id));
      toast.success("Topic deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete topic.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Topics</h1>
          <p className="text-muted-foreground text-sm">
            Tone + style anchors for the rewrite engine.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" /> New topic
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        {topics.map((t) => (
          <div
            key={t.id}
            className="bg-card flex items-start gap-3 rounded-xl border p-4"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="truncate font-medium">{t.name}</h3>
                {t.styles.length > 0 && (
                  <span className="text-muted-foreground bg-muted rounded-full px-2 py-0.5 text-xs">
                    {t.styles.length} example{t.styles.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              {t.toneHint && (
                <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm">
                  {t.toneHint}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                size="icon"
                variant="ghost"
                onClick={() => openEdit(t)}
                aria-label="Edit topic"
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => remove(t)}
                aria-label="Delete topic"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        {topics.length === 0 && (
          <p className="text-muted-foreground py-8 text-center text-sm">
            No topics yet. Create your first one.
          </p>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit topic" : "New topic"}</DialogTitle>
            <DialogDescription>
              Style examples teach the AI your voice for this topic.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="topic-name">Name</Label>
              <Input
                id="topic-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Surfing"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="topic-tone">Tone hint</Label>
              <Textarea
                id="topic-tone"
                value={toneHint}
                onChange={(e) => setToneHint(e.target.value)}
                placeholder="e.g. Reflective, opinionated."
                className="min-h-16"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Style examples ({samples.length}/{MAX_SAMPLES})</Label>
                {samples.length < MAX_SAMPLES && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setSamples((s) => [...s, ""])}
                  >
                    <Plus className="mr-1 h-3 w-3" /> Add
                  </Button>
                )}
              </div>
              {samples.map((s, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Textarea
                    value={s}
                    onChange={(e) =>
                      setSamples((prev) =>
                        prev.map((x, j) => (j === i ? e.target.value : x)),
                      )
                    }
                    placeholder="Paste a past tweet that sounds like you…"
                    className="min-h-16 flex-1"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="mt-1"
                    onClick={() =>
                      setSamples((prev) => prev.filter((_, j) => j !== i))
                    }
                    aria-label="Remove example"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create topic"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
