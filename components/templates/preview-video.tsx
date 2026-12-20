"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

interface PreviewVideoProps {
  src: string;
  poster?: string | null;
  className?: string;
  /** Fraction of the element that must be visible before it starts playing. */
  threshold?: number;
  /** Let the pointer reach the video (controls, unmute button, etc.). */
  interactive?: boolean;
  controls?: boolean;
  muted?: boolean;
  loop?: boolean;
}

/**
 * The source index publishes a short MP4 preview per template. Showing it as a
 * muted, looping, in-view clip is how the catalog is meant to be browsed; the
 * file is streamed from the source, never re-encoded here.
 */
export function PreviewVideo({
  src,
  poster,
  className,
  threshold = 0.3,
  interactive = false,
  controls = false,
  muted = true,
  loop = true,
}: PreviewVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setVisible(entry.isIntersecting);
      },
      { threshold, rootMargin: "160px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (visible) {
      const attempt = element.play();
      if (attempt && typeof attempt.catch === "function") attempt.catch(() => {});
    } else {
      element.pause();
    }
  }, [visible]);

  if (failed) return null;

  return (
    <video
      ref={ref}
      // The file is only requested once the card is near the viewport.
      src={visible ? src : undefined}
      poster={poster ?? undefined}
      muted={muted}
      loop={loop}
      playsInline
      autoPlay
      preload="none"
      controls={controls}
      onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onError={() => setFailed(true)}
      className={cn(
        "h-full w-full bg-ink object-cover",
        interactive ? "" : "pointer-events-none",
        className,
      )}
      data-playing={playing ? "true" : "false"}
    >
      This browser cannot play the MP4 preview.
    </video>
  );
}
