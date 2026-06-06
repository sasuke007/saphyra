"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isRecordingSupported, pickRecordingMimeType } from "./mime";

export type RecorderStatus =
  | "idle"
  | "recording"
  | "paused"
  | "stopped";

export interface RecordingResult {
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
}

export interface UseRecorder {
  status: RecorderStatus;
  elapsedMs: number;
  /** Microphone level 0..1 for the meter. */
  level: number;
  error: string | null;
  result: RecordingResult | null;
  isSupported: boolean;
  start: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  reset: () => void;
}

export function useRecorder(): UseRecorder {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [isSupported, setIsSupported] = useState(true);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeRef = useRef<string>("audio/webm");

  // Web Audio for the level meter.
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  // Elapsed-time bookkeeping that survives pause/resume.
  const accumulatedRef = useRef(0);
  const segmentStartRef = useRef<number | null>(null);

  const cleanupAudioGraph = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (!isRecordingSupported()) {
      setIsSupported(false);
      setError("Audio recording isn't supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickRecordingMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mimeRef.current = recorder.mimeType || mimeType || "audio/webm";
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeRef.current });
        const url = URL.createObjectURL(blob);
        setResult({
          blob,
          url,
          mimeType: mimeRef.current,
          durationMs: accumulatedRef.current,
        });
        setStatus("stopped");
        cleanupAudioGraph();
        stopTracks();
      };

      // Level meter graph
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
      } catch {
        // Level meter is best-effort; recording still works without it.
      }

      recorderRef.current = recorder;
      accumulatedRef.current = 0;
      segmentStartRef.current = Date.now();
      setElapsedMs(0);

      // Animation loop: elapsed time + level meter (RMS of the waveform).
      const loop = () => {
        const now = Date.now();
        const live =
          segmentStartRef.current != null ? now - segmentStartRef.current : 0;
        setElapsedMs(accumulatedRef.current + live);

        const analyser = analyserRef.current;
        if (analyser) {
          const buf = new Uint8Array(analyser.fftSize);
          analyser.getByteTimeDomainData(buf);
          let sumSquares = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sumSquares += v * v;
          }
          const rms = Math.sqrt(sumSquares / buf.length);
          // Light smoothing + headroom so quiet speech still moves the meter.
          setLevel((prev) => prev * 0.6 + Math.min(1, rms * 2.2) * 0.4);
        }

        rafRef.current = requestAnimationFrame(loop);
      };

      // Timeslice so a crash near the end still yields partial chunks.
      recorder.start(1000);
      setStatus("recording");
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      stopTracks();
      cleanupAudioGraph();
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError(
          "Microphone access was denied. Enable it in your browser settings and try again.",
        );
      } else if (name === "NotFoundError") {
        setError("No microphone was found.");
      } else {
        setError(
          e instanceof Error ? e.message : "Couldn't start recording.",
        );
      }
      setStatus("idle");
    }
  }, [cleanupAudioGraph, stopTracks]);

  const pause = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    recorder.pause();
    if (segmentStartRef.current != null) {
      accumulatedRef.current += Date.now() - segmentStartRef.current;
      segmentStartRef.current = null;
    }
    setStatus("paused");
  }, []);

  const resume = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "paused") return;
    recorder.resume();
    segmentStartRef.current = Date.now();
    setStatus("recording");
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (segmentStartRef.current != null) {
      accumulatedRef.current += Date.now() - segmentStartRef.current;
      segmentStartRef.current = null;
    }
    if (recorder.state !== "inactive") recorder.stop();
  }, []);

  const reset = useCallback(() => {
    if (result?.url) URL.revokeObjectURL(result.url);
    setResult(null);
    setStatus("idle");
    setElapsedMs(0);
    setLevel(0);
    setError(null);
    accumulatedRef.current = 0;
    segmentStartRef.current = null;
    chunksRef.current = [];
  }, [result]);

  // Auto-pause when the tab is backgrounded (iOS suspends the mic).
  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === "hidden" &&
        recorderRef.current?.state === "recording"
      ) {
        pause();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [pause]);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      cleanupAudioGraph();
      stopTracks();
      if (result?.url) URL.revokeObjectURL(result.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    status,
    elapsedMs,
    level,
    error,
    result,
    isSupported,
    start,
    pause,
    resume,
    stop,
    reset,
  };
}
