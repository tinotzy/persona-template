"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Crop,
  Download,
  ImagePlus,
  Loader2,
  Pause,
  Pencil,
  Play,
  ShieldCheck,
  SquareStack,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { cn } from "@/lib/cn";
import {
  aspectOf,
  canvasSize,
  clampAspect,
  clipLengthOf,
} from "@/lib/editor/timeline";
import {
  PRESETS,
  describePlan,
  frameAt,
  planOf,
  presetById,
  presetFor,
  transitionLabel,
  type FrameEnv,
  type PresetId,
} from "@/lib/render/engine";
import { paintScene } from "@/lib/render/paint";

interface TemplateEditorProps {
  templateId: string;
  slotCount: number | null;
  ratio: string | null;
  width: number | null;
  height: number | null;
  durationS: number | null;
  appLabel: string;
  sourceEditorUrl: string;
}

interface SlotPhoto {
  id: string;
  url: string;
  name: string;
  image: HTMLImageElement | null;
  failed: boolean;
}

type SlotList = Array<SlotPhoto | undefined>;

interface ExportResult {
  url: string;
  size: number;
  ext: string;
}

const MAX_SLOTS = 12;
const MAX_BYTES = 25 * 1024 * 1024;
const MIME_CANDIDATES = [
  'video/mp4;codecs="avc1.42E01E"',
  "video/mp4",
  'video/webm;codecs="vp9"',
  "video/webm",
];

function pickMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TemplateEditor({
  templateId,
  slotCount,
  ratio,
  width,
  height,
  durationS,
  appLabel,
  sourceEditorUrl,
}: TemplateEditorProps) {
  const total = Math.max(1, Math.min(MAX_SLOTS, slotCount ?? MAX_SLOTS));
  const aspect = clampAspect(aspectOf(width, height, ratio));
  const size = useMemo(() => canvasSize(aspect), [aspect]);
  const clipLength = clipLengthOf(durationS, total);

  const [photos, setPhotos] = useState<SlotList>([]);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fit, setFit] = useState<"fill" | "fit">("fill");
  const [presetId, setPresetId] = useState<PresetId>(() =>
    presetFor(templateId, slotCount),
  );
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const cancelledRef = useRef(false);
  const lastPctRef = useRef(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<number | null>(null);
  const urlsRef = useRef<string[]>([]);
  const rafRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const plan = useMemo(
    () => planOf(presetId, { slotCount: total, durationS: clipLength }),
    [clipLength, presetId, total],
  );
  const planSummary = describePlan(plan);

  const stateRef = useRef({ photos, fit });
  stateRef.current = { photos, fit };

  /* ------------------------------------------------------------- rendering */

  const drawFrame = useCallback(
    (ctx: CanvasRenderingContext2D, time: number) => {
      const { width: W, height: H } = size;
      const { photos: list, fit: mode } = stateRef.current;
      const filled = list.filter(Boolean) as SlotPhoto[];

      ctx.save();
      ctx.fillStyle = "#151515";
      ctx.fillRect(0, 0, W, H);

      if (filled.length === 0) {
        ctx.fillStyle = "#F5F0E6";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#151515";
        ctx.font = `700 ${Math.round(W * 0.045)}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.fillText("ADD YOUR PHOTOS", W / 2, H / 2 - 8);
        ctx.font = `${Math.round(W * 0.032)}px ui-monospace, monospace`;
        ctx.fillText("LOCAL PREVIEW", W / 2, H / 2 + Math.round(W * 0.05));
        ctx.restore();
        return;
      }

      const images = Array.from({ length: total }, (_, index) => {
        const img = list[index]?.image;
        if (!img) return null;
        return {
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
        };
      });

      const env: FrameEnv = {
        width: W,
        height: H,
        slotCount: total,
        durationS: clipLength,
        fill: mode,
        images,
        presetId,
        seed: templateId,
      };
      const frame = frameAt(env, time);
      paintScene(
        ctx,
        frame,
        Array.from({ length: total }, (_, index) => list[index]?.image ?? null),
      );
    },
    [clipLength, presetId, size, templateId, total],
  );

  const renderStatic = useCallback(
    (index: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const per = clipLength / total;
      drawFrame(ctx, Math.min(clipLength - 0.001, index * per + per * 0.35));
      if (barRef.current) {
        barRef.current.style.width = `${Math.round((index / total) * 100)}%`;
      }
    },
    [clipLength, drawFrame, total],
  );

  useEffect(() => {
    if (!playing) renderStatic(active);
  }, [active, playing, renderStatic, size, fit]);

  useEffect(() => {
    if (!playing) return;
    const per = clipLength / total;
    const startAt = elapsedRef.current;
    let start = 0;

    const tick = (now: number) => {
      if (!start) start = now - startAt * 1000;
      const elapsed = ((now - start) / 1000) % clipLength;
      elapsedRef.current = elapsed;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) drawFrame(ctx, elapsed);
      if (barRef.current) {
        barRef.current.style.width = `${Math.round((elapsed / clipLength) * 100)}%`;
      }
      setActive((current) => {
        const next = Math.min(total - 1, Math.floor(elapsed / per));
        return next === current ? current : next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [clipLength, drawFrame, playing, total]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
    };
  }, []);

  /* ---------------------------------------------------------------- photos */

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
      const files = Array.from(fileList);
      const valid: File[] = [];

      for (const file of files) {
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
      if (valid.length === files.length) setError(null);

      const created: SlotPhoto[] = valid.map((file) => {
        const url = URL.createObjectURL(file);
        urlsRef.current.push(url);
        const image = typeof Image !== "undefined" ? new Image() : null;
        const entry: SlotPhoto = {
          id: `${file.name}-${file.size}-${url}`,
          url,
          name: file.name,
          image: null,
          failed: false,
        };
        if (image) {
          image.onload = () => {
            entry.image = image;
            if (!playing) renderStatic(active);
          };
          image.onerror = () => {
            entry.failed = true;
          };
          image.src = url;
        }
        return entry;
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
          else if (photo.url) URL.revokeObjectURL(photo.url);
        }
        return next;
      });

      setResult(null);
      setExportError(null);
      if (index !== null) setActive(index);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [total, playing, active, renderStatic],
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
    setResult(null);
  };

  const clearAll = () => {
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
    setPhotos([]);
    setActive(0);
    setPlaying(false);
    setResult(null);
    if (barRef.current) barRef.current.style.width = "0%";
    elapsedRef.current = 0;
  };

  /* ---------------------------------------------------------------- export */

  const cancelExport = () => {
    cancelledRef.current = true;
    recorderRef.current?.stop();
    recorderRef.current = null;
    setExporting(false);
    setExportProgress(0);
  };

  const exportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || photos.filter(Boolean).length === 0) return;

    const mime = pickMime();
    if (!mime) {
      setExportError("This browser cannot record video. Try Chrome, Edge or Safari 14.5+.");
      return;
    }

    setPlaying(false);
    setExporting(true);
    setExportError(null);
    setExportProgress(0);
    cancelledRef.current = false;
    lastPctRef.current = -1;
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);

    try {
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 6_000_000,
      });
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };

      const finished = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      const startTime = performance.now();

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const time = (now - startTime) / 1000;
          if (time >= clipLength) {
            const ctx = canvas.getContext("2d");
            if (ctx) drawFrame(ctx, clipLength - 0.02);
            resolve();
            return;
          }
          if (cancelledRef.current) {
            resolve();
            return;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) drawFrame(ctx, time);
          const pct = Math.round(Math.min(0.99, time / clipLength) * 100);
          if (pct !== lastPctRef.current) {
            lastPctRef.current = pct;
            setExportProgress(pct / 100);
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      await finished;
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;

      if (cancelledRef.current) {
        setExporting(false);
        setExportProgress(0);
        return;
      }

      const blob = new Blob(chunks, { type: mime });
      if (blob.size === 0) {
        setExportError("The recording came back empty. Try again with fewer or smaller photos.");
        setExporting(false);
        return;
      }

      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      setResult({ url, size: blob.size, ext: mime.includes("mp4") ? "mp4" : "webm" });
      setExportProgress(1);
      elapsedRef.current = 0;
      setPlaying(false);
      renderStatic(active);
    } catch (caught) {
      console.error("[editor] export failed", caught);
      setExportError("Recording failed in this browser. Try Chrome on desktop or Android.");
    } finally {
      setExporting(false);
    }
  };

  /* ------------------------------------------------------------------- ui */

  const filled = photos.filter(Boolean).length;
  const slots = Array.from({ length: total }, (_, index) => photos[index]);
  const fileName = `persona-${templateId}-preview`;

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
            Photo workbench
          </span>
          <span className="tag bg-paper">
            {slotCount === null ? "slot count n/a" : `${total} slots`}
          </span>
          <span className="tag bg-ink text-paper">{clipLength.toFixed(1)}s</span>
          <span className="tag bg-paper">{presetById(presetId).name}</span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/70">
          on-device · nothing uploaded
        </span>
      </div>

      <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-12">
        {/* ------------------------------------------------------------ stage */}
        <div className="lg:col-span-7">
          <div
            role="group"
            aria-label="Photo workbench preview"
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
              "relative mx-auto overflow-hidden border-[3px] border-ink bg-ink",
              dragging && "outline outline-[3px] outline-offset-[-6px] outline-yellow",
            )}
            style={{ maxWidth: `calc(70vh * ${aspect})` }}
          >
            <canvas
              ref={canvasRef}
              width={size.width}
              height={size.height}
              className="block h-auto w-full"
              aria-label={`${total}-slot preview at ${ratio ?? "the source ratio"}`}
            />

            <div className="pointer-events-none absolute left-2 top-2 grid h-7 min-w-7 place-items-center border-[3px] border-ink bg-yellow px-1 font-mono text-[10px] font-bold">
              {active + 1}/{total}
            </div>

            {filled === 0 ? (
              <div className="absolute inset-0 grid place-items-center bg-paper/70 px-4">
                <button
                  type="button"
                  onClick={() => openPicker(null)}
                  className="btn btn-sm btn-primary"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={3} />
                  Choose photos
                </button>
              </div>
            ) : null}

            <div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((value) => !value)}
                  disabled={filled === 0 || exporting}
                  aria-pressed={playing}
                  className="btn btn-sm btn-paper disabled:opacity-60"
                >
                  {playing ? (
                    <Pause className="h-3.5 w-3.5" strokeWidth={3} />
                  ) : (
                    <Play className="h-3.5 w-3.5" strokeWidth={3} />
                  )}
                  {playing ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  onClick={() => setFit(fit === "fill" ? "fit" : "fill")}
                  className="btn btn-sm btn-paper"
                  aria-pressed={fit === "fit"}
                >
                  <Crop className="h-3.5 w-3.5" strokeWidth={3} />
                  {fit === "fill" ? "Fill" : "Fit"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => openPicker(active)}
                className="btn btn-sm btn-paper"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={3} />
                Replace
              </button>
            </div>

            {exporting ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/75 px-4 text-paper">
                <div className="w-full max-w-xs text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin" strokeWidth={3} />
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em]">
                    Recording {Math.round(exportProgress * 100)}%
                  </p>
                  <div className="mt-2 h-2 border-2 border-paper">
                    <div
                      className="h-full bg-yellow"
                      style={{ width: `${Math.round(exportProgress * 100)}%` }}
                    />
                  </div>
                  <button type="button" onClick={cancelExport} className="btn btn-sm btn-paper mt-3">
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-2 h-2 border-[3px] border-ink bg-paper">
            <div ref={barRef} className="h-full bg-ink" style={{ width: "0%" }} />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
              {filled}/{total} filled · {fit} mode ·{" "}
              {durationS ? `${durationS.toFixed(1)}s runtime` : `${clipLength.toFixed(1)}s clip`}
            </p>
            <div className="flex flex-wrap gap-1.5">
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

          <div className="mt-3 border-[3px] border-ink bg-paper-dim px-2.5 py-2">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
              Render engine v1 · preset
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label="Render preset">
              {PRESETS.map((preset) => {
                const selected = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPresetId(preset.id);
                      setResult(null);
                      setExportError(null);
                    }}
                    className={cn(
                      "border-[3px] border-ink px-2 py-1.5 text-left font-mono text-[9px] font-bold uppercase tracking-[0.1em] transition-transform hover:-translate-y-0.5",
                      selected ? "bg-ink text-paper" : "bg-paper",
                    )}
                  >
                    {preset.name}
                    <span
                      aria-hidden="true"
                      className="mt-1 block h-1 w-full border-2 border-ink"
                      style={{ backgroundColor: selected ? preset.accent : "#F5F0E6" }}
                    />
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink/80">
              {presetById(presetId).blurb}
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/60">
              {planSummary}
            </p>
          </div>

          <button
            type="button"
            onClick={exportVideo}
            disabled={filled === 0 || exporting}
            className="btn btn-primary mt-3 w-full disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
            ) : (
              <SquareStack className="h-4 w-4" strokeWidth={2.8} />
            )}
            {exporting ? `Recording ${Math.round(exportProgress * 100)}%` : "Export preview video"}
          </button>

          {exportError ? (
            <p
              role="alert"
              className="mt-2 border-[3px] border-ink bg-coral px-2 py-1.5 text-[11px] leading-relaxed"
            >
              {exportError}
            </p>
          ) : null}

          {result ? (
            <div className="mt-2 border-[3px] border-ink bg-green px-3 py-2.5">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
                Clip ready · {formatBytes(result.size)} · {result.ext.toUpperCase()}
              </p>
              <a
                href={result.url}
                download={`${fileName}.${result.ext}`}
                className="btn btn-sm btn-paper mt-2 w-full"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={3} />
                Save {fileName}.{result.ext}
              </a>
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/70">
                {presetById(presetId).name} · {total} slots · {clipLength.toFixed(1)}s · {fit} crop
              </p>
            </div>
          ) : null}

          <div className="mt-3 border-[3px] border-ink bg-blue px-3 py-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.8} />
              What this export is
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink/80">
              Your photos, this record&apos;s slot count, ratio and runtime, drawn by{" "}
              <strong>our own render engine</strong> with the{" "}
              <strong>{presetById(presetId).name}</strong> preset ({transitionLabel(plan)}). It is
              not the{" "}
              {appLabel} template&apos;s own transitions — those live only in the source project —
              and nothing is uploaded.
            </p>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
              Record #{templateId} · {playing ? "playing" : exporting ? "recording" : "idle"}
            </p>
            <a
              href={sourceEditorUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-sm btn-paper mt-2.5 w-full"
            >
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={3} />
              Open the real editor on the source
            </a>
            <p className="mt-1 font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-ink/70">
              Real transitions + HD render happen there, with the same photo slots.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
