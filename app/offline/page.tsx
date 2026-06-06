import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline — Speak-to-Post" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold">You&apos;re offline</h1>
      <p className="text-muted-foreground max-w-xs text-sm">
        This page isn&apos;t cached. You can still record — your audio is saved
        and will transcribe automatically once you&apos;re back online.
      </p>
    </div>
  );
}
