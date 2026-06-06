"use client";

import { useEffect, useRef } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TweetCardProps {
  text: string;
  charCount: number;
  limit: number;
  /** "1/3" style position label for threads. */
  position?: string;
  /** Marks the link-carrying reply tweet. */
  isLinkReply?: boolean;
  editable?: boolean;
  onChange?: (text: string) => void;
  onCopy?: () => void;
  onRemove?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export function TweetCard({
  text,
  charCount,
  limit,
  position,
  isLinkReply,
  editable = true,
  onChange,
  onCopy,
  onRemove,
  onMoveUp,
  onMoveDown,
}: TweetCardProps) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const over = charCount > limit;

  // Auto-grow the textarea to fit its content.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [text, editable]);

  return (
    <div
      className={cn(
        "group bg-card relative rounded-xl border p-4 shadow-sm transition-colors",
        over && "border-destructive/60",
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        {(onMoveUp || onMoveDown) && (
          <div className="flex flex-col">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={!onMoveUp}
              aria-label="Move up"
              className="text-muted-foreground/60 hover:text-foreground disabled:opacity-30"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={!onMoveDown}
              aria-label="Move down"
              className="text-muted-foreground/60 hover:text-foreground disabled:opacity-30"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {position && (
          <span className="text-muted-foreground bg-muted rounded-full px-2 py-0.5 text-xs font-medium">
            {position}
          </span>
        )}
        {isLinkReply && (
          <span className="text-muted-foreground inline-flex items-center gap-1 text-xs font-medium">
            <Link2 className="h-3.5 w-3.5" /> link reply
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {onCopy && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={onCopy}
              aria-label="Copy tweet"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          )}
          {onRemove && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive h-7 w-7"
              onClick={onRemove}
              aria-label="Remove tweet"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {editable ? (
        <textarea
          ref={taRef}
          value={text}
          onChange={(e) => onChange?.(e.target.value)}
          rows={2}
          className="placeholder:text-muted-foreground w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none"
          placeholder="Tweet text…"
        />
      ) : (
        <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{text}</p>
      )}

      <div className="mt-2 flex justify-end">
        <span
          className={cn(
            "text-xs tabular-nums",
            over ? "text-destructive font-medium" : "text-muted-foreground",
          )}
        >
          {charCount}/{limit}
        </span>
      </div>
    </div>
  );
}
