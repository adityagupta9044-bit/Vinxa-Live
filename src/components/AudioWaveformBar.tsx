import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Pause } from "lucide-react";

interface AudioWaveformBarProps {
  isRecording: boolean;
  isMuted: boolean;
  isPaused: boolean;
  sharedStream: MediaStream | null;
  lastActivityTs: number;
}

const BAR_COUNT = 36;

export const AudioWaveformBar: React.FC<AudioWaveformBarProps> = ({
  isRecording,
  isMuted,
  isPaused,
  sharedStream,
  lastActivityTs,
}) => {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.12));
  const [micMode, setMicMode] = useState<"live" | "cadence" | "idle">("idle");
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const activityRef = useRef<number>(lastActivityTs);

  useEffect(() => {
    activityRef.current = lastActivityTs;
  }, [lastActivityTs]);

  useEffect(() => {
    let cancelled = false;

    const cleanup = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };

    if (!isRecording || isMuted || isPaused) {
      cleanup();
      setMicMode("idle");
      setLevels(Array(BAR_COUNT).fill(0.1));
      return;
    }

    const startCadenceFallback = () => {
      setMicMode("cadence");
      let phase = 0;
      const tick = () => {
        if (cancelled) return;
        phase += 0.14;
        const msSinceSpeech = Date.now() - activityRef.current;
        if (msSinceSpeech >= 1800) {
          setLevels(Array(BAR_COUNT).fill(0.12));
          rafRef.current = requestAnimationFrame(tick);
          return;
        }
        const boost = 0.65;
        const next = Array.from({ length: BAR_COUNT }, (_, i) => {
          const centerWeight = 1 - Math.abs(i - BAR_COUNT / 2) / (BAR_COUNT / 1.6);
          const wave =
            Math.sin(phase + i * 0.42) * 0.35 +
            Math.cos(phase * 1.7 - i * 0.25) * 0.25 +
            0.4;
          return Math.max(0.12, Math.min(1, wave * boost * (0.65 + centerWeight * 0.6)));
        });
        setLevels(next);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    const initAnalyser = async () => {
      try {
        let streamToUse: MediaStream | null = null;
        if (sharedStream && sharedStream.getAudioTracks().length > 0) {
          streamToUse = sharedStream;
        } else if (navigator.mediaDevices?.getUserMedia) {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (cancelled) {
            micStream.getTracks().forEach((t) => t.stop());
            return;
          }
          micStreamRef.current = micStream;
          streamToUse = micStream;
        }

        if (!streamToUse) {
          startCadenceFallback();
          return;
        }

        const AudioContextClass =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioContextClass();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaStreamSource(streamToUse);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        setMicMode("live");

        const renderFrame = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(dataArray);
          const usableBins = Math.min(dataArray.length, BAR_COUNT);
          const next = Array.from({ length: BAR_COUNT }, (_, i) => {
            const binIndex = Math.floor((i / BAR_COUNT) * usableBins);
            const normalized = dataArray[binIndex] / 255;
            return Math.max(0.12, Math.min(1, normalized * 1.15));
          });
          setLevels(next);
          rafRef.current = requestAnimationFrame(renderFrame);
        };
        rafRef.current = requestAnimationFrame(renderFrame);
      } catch {
        if (!cancelled) {
          startCadenceFallback();
        }
      }
    };

    initAnalyser();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [isRecording, isMuted, isPaused, sharedStream]);

  const statusLabel = isPaused
    ? "Paused"
    : isMuted
    ? "Mic Muted"
    : micMode === "live"
    ? "Live Audio"
    : "Listening";

  return (
    <div className="flex items-center gap-3 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/80">
      <div className="flex items-center gap-2 shrink-0">
        {isPaused ? (
          <Pause className="w-3.5 h-3.5 text-amber-500" />
        ) : isMuted ? (
          <MicOff className="w-3.5 h-3.5 text-rose-500" />
        ) : (
          <Mic className="w-3.5 h-3.5 text-emerald-500" />
        )}
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
          {statusLabel}
        </span>
      </div>

      <div
        className="flex-1 flex items-center justify-between gap-[3px] h-7 overflow-hidden"
        aria-label="Live audio waveform"
      >
        {levels.map((level, idx) => (
          <div
            key={idx}
            className={`flex-1 max-w-[4px] h-full flex items-center justify-center`}
          >
            <span
              className={`w-full h-full rounded-full origin-center transition-transform duration-75 ${
                isMuted || isPaused
                  ? "bg-zinc-300 dark:bg-zinc-700"
                  : level > 0.65
                  ? "bg-indigo-500 dark:bg-indigo-400"
                  : "bg-zinc-400 dark:bg-zinc-500"
              }`}
              style={{ transform: `scaleY(${level})` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
