"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Pause, Pencil, Play, ShieldCheck, Trash2, Upload, X } from "lucide-react";

import { cn } from "@/lib/cn";

interface SlotPlannerProps {
  templateId: string;
  slotCount: number | null;
  ratio: string | null;
  width: number | null;
  height: number | null;
  durationS: number | null;
  appLabel: string;
}

interface SlotPhoto {
  id: string;
  url: string;
  name: string;
}

type SlotList = Array<SlotPhoto | undefined>;

const MAX_SLOTS = 12;
const MAX_BYTES = 25 * 1024 * 1024;

function aspectOf(width: number | null, height: number | null, ratio: string | null): number {
  if (width && height) return width / height;
  if (ratio) {
    const [a, b] = ratio.split(":").map((part) => Number(part));
    if (a && b) return a / b;
  }
  return 9 / 16;
}

export function SlotPlanner({
  templateId,
  slotCount,
  ratio,
  width,
  height,
  durationS,
  appLabel,
}: SlotPlannerProps) {
  const total = Math.max(1, Math.min(MAX_SLOTS, slotCount ?? MAX_SLOTS));
  const aspect = Math.min(3, Math.max(0.3, aspectOf(width, height, ratio)));

  const [photos, setPhotos] = useState<SlotList>([]);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<number | null>(null);
  const urlsRef = useRef<string[]>([]);

  // Every object URL is revoked when the planner unmounts.
  useEffect(() => {
    const urls = urlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.length = 0;
    };
  }, []);

  useEffect(() => {
    if (playing && photos.filter(Boolean).length < 2) setPlaying(false);
  }, [playing, photos]);

  useEffect(() => {
    if (!playing) return;
    const seconds = durationS ?? total * 1.5;
    const perSlot = Math.min(1400, Math.max(450, (seconds * 1000) / total));
    const timer = window.setInterval(() => {
      setActive((index) => (index + 1) % total);
    }, perSlot);
    return () => window.clearInterval(timer);
  }, [playing, durationS, total]);

  const openPicker = (index: number | null) => {
    targetRef.current = index;
    inputRef.current?.click();
  };

  const releaseIfUnused = (photo: SlotPhoto, list: SlotList) => {
    if (!list.some((item) => item?.url === photo.url)) URL.revokeObjectURL(photo.url);
  };

  const acceptFiles = useCallback(
    (fileList: FileList | null, index: number | null) => {
      if (!fileList || fileList.length === 0) return;

      const valid: File[] = [];
      for (const file of Array.from(fileList)) {
        if (!file.type.startsWith("image/")) {
          setError(`“${file.name}” is not an image file.`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          setError(`“${file.name}” is larger than 25 MB.`);
          continue;
        }
        valid.push(file);
      }
      if (valid.length === 0) return;
      if (valid.length === fileList.length) setError(null);

      const created: SlotPhoto[] = valid.map((file) => {
        const url = URL.createObjectURL(file);
        urlsRef.current.push(url);
        return { id: `${file.name}-${file.size}-${url}`, url, name: file.name };
      });

      setPhotos((current) => {
        const next: SlotList = [...current];

        if (index !== null && index < total) {
          const replaced = next[index];
          next[index] = created.shift();
          if (replaced) releaseIfUnused(replaced, next);
        }

        for (const photo of created) {
          const hole = next.findIndex((item) => !item);
          if (hole >= 0) next[hole] = photo;
          else if (next.length < total) next.push(photo);
          else URL.revokeObjectURL(photo.url);
        }

        return next;
      });

      setActive(index !== null ? index : (current) => Math.min(current, total - 1));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [total],
  );

  const removeAt = (index: number) => {
    setPhotos((current) => {
      const next: SlotList = [...current];
      const removed = next[index];
      next[index] = undefined;
      if (removed) releaseIfUnused(removed, next);
      return next;
    });
    setPlaying(false);
    setError(null);
  };

  const clearAll = () => {
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
    setPhotos([]);
    setActive(0);
    setPlaying(false);
    setError(null);
  };

  const filled = photos.filter(Boolean).length;
  const current = photos[active];
  const slots = Array.from({ length: total }, (_, index) => photos[index]);

  return (
    <div className="border-[3px] border-ink bg-paper shadow-hard">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(event) => {
          acceptFiles(event.target.files, targetRef.current);
          targetRef.current = null;
          event.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-ink bg-yellow px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
            Fill the slots
          </span>
          <span className="tag bg-paper">
            {slotCount === null ? "slot count n/a" : `${total} slots`}
          </span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/70">
          local preview · nothing uploaded
        </span>
      </div>

      <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-12">
        {/* ------------------------------------------------------------ frame */}
        <div className="lg:col-span-7">
          <div
            role="group"
            aria-label="Slot preview frame"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              acceptFiles(event.dataTransfer.files, null);
            }}
            className={cn(
              "relative flex items-center justify-center overflow-hidden border-[3px] border-ink bg-ink",
              dragging && "outline outline-[3px] outline-offset-[-6px] outline-yellow",
            )}
            style={{
              aspectRatio: String(aspect),
              maxWidth: `calc(70vh * ${aspect})`,
              marginInline: "auto",
            }}
          >
            {current ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.url}
                alt={`Preview of slot ${active + 1}`}
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-paper-dim px-6 text-center">
                <ImagePlus className="h-8 w-8 text-ink/50" strokeWidth={2.4} />
                <p className="font-display text-sm uppercase leading-tight">
                  {dragging ? "Drop to fill" : "Drop photos here"}
                </p>
                <p className="max-w-[26ch] font-mono text-[10px] uppercase tracking-[0.12em] text-ink/70">
                  {slotCount === null
                    ? "No slot count published — up to 12 preview frames."
                    : `${total} frames at ${ratio ?? "unpublished ratio"}`}
                </p>
                <button
                  type="button"
                  onClick={() => openPicker(null)}
                  className="btn btn-sm btn-primary"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={3} />
                  Choose photos
                </button>
              </div>
            )}

            {current ? (
              <>
                <span className="pointer-events-none absolute left-2 top-2 grid h-7 min-w-7 place-items-center border-[3px] border-ink bg-yellow px-1 font-mono text-[10px] font-bold">
                  {active + 1}/{total}
                </span>
                <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((value) => !value)}
                    disabled={filled < 2}
                    aria-pressed={playing}
                    className="btn btn-sm btn-paper disabled:opacity-60"
                  >
                    {playing ? (
                      <Pause className="h-3.5 w-3.5" strokeWidth={3} />
                    ) : (
                      <Play className="h-3.5 w-3.5" strokeWidth={3} />
                    )}
                    {playing ? "Pause" : "Play order"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openPicker(active)}
                    className="btn btn-sm btn-paper"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={3} />
                    Replace
                  </button>
                </div>
              </>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
              {filled}/{total} filled ·{" "}
              {durationS ? `${durationS.toFixed(1)}s runtime` : "runtime n/a"}
            </p>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => openPicker(null)} className="btn btn-sm btn-paper">
                <ImagePlus className="h-3.5 w-3.5" strokeWidth={3} />
                Add photos
              </button>
              {filled > 0 ? (
                <button type="button" onClick={clearAll} className="btn btn-sm btn-paper">
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={3} />
                  Clear
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------------ slots */}
        <div className="lg:col-span-5">
          <ul className="grid grid-cols-3 gap-2">
            {slots.map((photo, index) => (
              <li key={index}>
                <div
                  className={cn(
                    "relative aspect-square overflow-hidden border-[3px] border-ink",
                    index === active ? "bg-yellow" : "bg-paper-dim",
                  )}
                >
                  {photo ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={`Slot ${index + 1}`}
                        className="h-full w-full object-cover"
                        draggable={false}
                      />
                      <button
                        type="button"
                        onClick={() => removeAt(index)}
                        aria-label={`Remove photo from slot ${index + 1}`}
                        className="absolute right-0.5 top-0.5 grid h-6 w-6 place-items-center border-2 border-ink bg-paper transition-colors hover:bg-coral"
                      >
                        <X className="h-3 w-3" strokeWidth={3} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openPicker(index)}
                        aria-label={`Replace photo in slot ${index + 1}`}
                        className="absolute bottom-0 right-0 grid h-6 w-6 place-items-center border-2 border-ink bg-paper transition-colors hover:bg-blue"
                      >
                        <Pencil className="h-3 w-3" strokeWidth={3} />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openPicker(index)}
                      aria-label={`Add photo to slot ${index + 1}`}
                      className="grid h-full w-full place-items-center transition-colors hover:bg-yellow"
                    >
                      <ImagePlus className="h-5 w-5 text-ink/55" strokeWidth={2.4} />
                    </button>
                  )}
                  <span className="pointer-events-none absolute bottom-0 left-0 grid h-5 min-w-5 place-items-center border-r-2 border-t-2 border-ink bg-paper px-1 font-mono text-[9px] font-bold">
                    {index + 1}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {error ? (
            <p
              role="alert"
              className="mt-2 border-[3px] border-ink bg-coral px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.1em]"
            >
              {error}
            </p>
          ) : null}

          <div className="mt-3 border-[3px] border-ink bg-blue px-3 py-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.8} />
              Stays on your device
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink/80">
              Photos are read locally with object URLs — no upload, no storage, gone when you
              reload. Persona Template cannot render an {appLabel} project, so this board only
              checks order and pacing. Apply the template in {appLabel} to export the real video.
            </p>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
              Record #{templateId} · {playing ? "playing order" : "paused"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
