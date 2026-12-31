"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useText } from "@/components/language";
import { buttonClass } from "@/components/ui";

const CALM = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(CALM);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Steps through lines at reading speed and stops at the last one. With `autoplay` it starts at the
 * first line, unless the visitor prefers reduced motion. Without it, it rests on the last line.
 */
export function usePlayback(lines: string[], { autoplay = false } = {}) {
  const last = lines.length - 1;
  const calm = useSyncExternalStore(subscribe, () => window.matchMedia(CALM).matches, () => false);
  const [step, setStep] = useState<number | null>(autoplay ? 0 : null);
  const [wanted, setWanted] = useState<boolean | null>(null);
  // A new line ends a replay, so the latest one is on screen.
  const [seen, setSeen] = useState(lines.length);
  if (seen !== lines.length) {
    setSeen(lines.length);
    setStep(null);
  }
  const playing = step !== null && step < last && (wanted ?? !calm);
  const readingTime = 1800 + Math.min(lines[step ?? last]?.length ?? 0, 180) * 35;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setStep(step + 1 < last ? step + 1 : null), readingTime);
    return () => clearTimeout(timer);
  }, [playing, step, last, readingTime]);

  function play() {
    setStep((now) => now ?? 0);
    setWanted(true);
  }
  function startOver() {
    setStep(0);
    setWanted(true);
  }
  return { shown: step ?? last, playing, play, pause: () => setWanted(false), startOver };
}

export function PlaybackControls({
  playing,
  play,
  pause,
  startOver,
}: ReturnType<typeof usePlayback>) {
  const text = useText().t.playback;
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" onClick={startOver} className={buttonClass("secondary")}>
        {text.startOver}
      </button>
      <button type="button" onClick={playing ? pause : play} className={`${buttonClass()} min-w-36`}>
        {playing ? text.pause : text.play}
      </button>
    </div>
  );
}
