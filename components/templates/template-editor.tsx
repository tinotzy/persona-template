"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowUpRight,
  Crop,
  Download,
  ImagePlus,
  Link2,
  Loader2,
  Pause,
  Pencil,
  ListPlus,
  Play,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  SquareStack,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import Link from "next/link";

import { cn } from "@/lib/cn";
import {
  bitrateFor,
  describeExportBudget,
  isHeavyExport,
} from "@/lib/editor/export-budget";
import { decodeShareState, encodeShareState } from "@/lib/editor/share-state";
import {
  MAX_QUEUE_JOBS,
  makeQueueJob,
  readQueue,
  saveQueueJob,
} from "@/lib/editor/export-queue";
import { pickRecorderMime } from "@/lib/editor/record-job";
import {
  emptyHistory,
  pushSnapshot,
  redoSnapshot,
  undoSnapshot,
  urlsInUse,
  type HistoryState,
} from "@/lib/editor/slot-history";
import {
  aspectOf,
  canvasSize,
  clampAspect,
  clipLengthOf,
  sizeForShortEdge,
} from "@/lib/editor/timeline";
import {
  MAX_CLIP_S,
  MAX_PLAN_SLOTS,
  MAX_SLOT_S,
  MIN_SLOT_S,
  PRESETS,
  describePlan,
  frameAt,
  locate,
  planOf,
  presetById,
  presetFor,
  transitionLabel,
  type FrameEnv,
  type PresetId,
  type SlotTransform,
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
  /** The template's own published preview, used as a reference next to the canvas. */
  previewUrl?: string | null;
  /** Set false for drafts that have no catalog record to look timing up for. */
  sourceTiming?: boolean;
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
  spec: string;
}

type Quality = "720" | "1080" | "source";

const FRAMING = { zoom: 1, offsetX: 0, offsetY: 0 } as const;
/** The slot grid is three columns wide; arrows move by one cell, so this matters. */
const SLOT_COLUMNS = 3;

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}
const MAX_BYTES = 25 * 1024 * 1024;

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
  previewUrl = null,
  sourceTiming = true,
  sourceEditorUrl,
}: TemplateEditorProps) {
  // The catalog publishes up to 27 slots; capping lower silently dropped slots.
  const total = Math.max(1, Math.min(MAX_PLAN_SLOTS, slotCount ?? MAX_PLAN_SLOTS));
  const aspect = clampAspect(aspectOf(width, height, ratio));
  const size = useMemo(() => canvasSize(aspect), [aspect]);
  const baseLength = clipLengthOf(durationS, total);

  const [photos, setPhotos] = useState<SlotList>([]);
  const [active, setActive] = useState(0);
  /**
   * Which tile the keyboard is on. Kept apart from `active`, because the playhead
   * moves `active` every frame while the clip plays and a roving tabindex must not
   * chase it. Arrow keys move both, so the framing panel follows the tile you walk
   * onto.
   */
  const [focusIndex, setFocusIndex] = useState(0);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [playing, setPlaying] = useState(false);
  const [fit, setFit] = useState<"fill" | "fit">("fill");
  const [presetId, setPresetId] = useState<PresetId>(() =>
    presetFor(templateId, slotCount),
  );
  /**
   * `null` means "tile the runtime evenly". A list means the user pinned how long
   * each slot stays on screen — the only way to follow the source's rhythm, since
   * neither the catalog nor the detail endpoint publishes per-slot timing.
   */
  const [pacing, setPacing] = useState<number[] | null>(null);
  /**
   * Where the pacing came from, as far as this session knows. `idle` while the
   * lookup is still in flight, `none` when the source publishes no schedule —
   * both states are printed, so a manual schedule never looks automatic.
   */
  const [timingState, setTimingState] = useState<
    "idle" | "loading" | "source" | "none"
  >(sourceTiming ? "idle" : "none");
  /**
   * Which source the schedule came from: our own scrape's proof first, the page
   * second. Kept apart so the provenance line never claims the page published
   * something only the scrape could read.
   */
  const [timingOrigin, setTimingOrigin] = useState<"store" | "scrape" | "page" | null>(null);
  const pacingTouchedRef = useRef(false);
  const [transforms, setTransforms] = useState<Array<SlotTransform | null>>([]);
  const [timeS, setTimeS] = useState(0);
  const [quality, setQuality] = useState<Quality>("1080");
  /** True when this session opened from a link that carried settings. */
  const [shareRestored, setShareRestored] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const photosRef = useRef<SlotList>([]);
  const [fps, setFps] = useState<30 | 60>(30);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  /** How many clips are waiting in the export queue, and how the last save went. */
  const [queueCount, setQueueCount] = useState(0);
  const [queueState, setQueueState] = useState<"idle" | "saving" | "saved">("idle");
  const [queueError, setQueueError] = useState<string | null>(null);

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

  /** How many clips are already waiting, so the button can say so before a save. */
  useEffect(() => {
    let alive = true;
    readQueue()
      .then((jobs) => {
        if (alive) setQueueCount(jobs.length);
      })
      .catch(() => {
        // No IndexedDB (private mode, old browser): the button still saves, the counter
        // just stays quiet rather than blocking the workbench.
      });
    return () => {
      alive = false;
    };
  }, []);

  const plan = useMemo(
    () => planOf(presetId, { slotCount: total, durationS: baseLength, slotDurations: pacing }),
    [baseLength, pacing, presetId, total],
  );
  const clipLength = plan.durationS;
  const planSummary = describePlan(plan);
  const qualityEdge =
    quality === "source"
      ? Math.min(2160, Math.max(480, Math.min(width ?? 1080, height ?? 1080)))
      : Number(quality);
  const exportSize = sizeForShortEdge(aspect, qualityEdge);

  const stateRef = useRef({ photos, fit, transforms });
  stateRef.current = { photos, fit, transforms };
  photosRef.current = photos;
  const timeUiRef = useRef(0);

  /* ------------------------------------------------------------- rendering */

  const drawFrame = useCallback(
    (ctx: CanvasRenderingContext2D, time: number) => {
      // Size comes from the canvas itself so the same painter can draw the
      // on-screen preview and an off-screen export at any resolution.
      const W = ctx.canvas.width;
      const H = ctx.canvas.height;
      const { photos: list, fit: mode, transforms: framing } = stateRef.current;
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
        slotDurations: plan.custom ? plan.slotDurations : null,
        fill: mode,
        images,
        presetId,
        seed: templateId,
        transforms: framing,
      };
      const frame = frameAt(env, time);
      paintScene(
        ctx,
        frame,
        Array.from({ length: total }, (_, index) => list[index]?.image ?? null),
      );
    },
    // `transforms` is read through the ref, but changing it must invalidate
    // this callback so the still frame repaints after a framing tweak.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clipLength, plan, presetId, templateId, total, transforms],
  );

  const showTime = useCallback(
    (time: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const clamped = Math.min(clipLength, Math.max(0, time));
      elapsedRef.current = clamped;
      timeUiRef.current = clamped;
      setTimeS(clamped);
      if (ctx) drawFrame(ctx, Math.min(clipLength - 0.001, clamped));
      if (barRef.current) {
        barRef.current.style.width = `${Math.round((clamped / clipLength) * 100)}%`;
      }
    },
    [clipLength, drawFrame],
  );

  const renderStatic = useCallback(
    (index: number) => {
      const segment = plan.segments[index];
      const start = segment ? segment.start : 0;
      const span = segment ? segment.end - segment.start : clipLength;
      showTime(Math.min(clipLength - 0.001, start + span * 0.35));
    },
    [clipLength, plan.segments, showTime],
  );

  useEffect(() => {
    if (!playing) renderStatic(active);
  }, [active, playing, renderStatic, size, fit]);

  useEffect(() => {
    if (!playing) return;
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
      if (Math.abs(elapsed - timeUiRef.current) > 0.08) {
        timeUiRef.current = elapsed;
        setTimeS(elapsed);
      }
      setActive((current) => {
        const next = locate(plan, elapsed).index;
        return next === current ? current : next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [clipLength, drawFrame, plan, playing, total]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
    };
  }, []);

  /* ---------------------------------------------------------------- photos */

  const activeFraming = transforms[active] ?? FRAMING;

  const patchFraming = (patch: Partial<SlotTransform>) => {
    setTransforms((current) => {
      const next = [...current];
      next[active] = { ...(next[active] ?? FRAMING), ...patch };
      return next;
    });
    setResult(null);
  };

  const resetFraming = () => {
    setTransforms((current) => {
      const next = [...current];
      next[active] = null;
      return next;
    });
    setResult(null);
  };

  const scrubTo = (clientX: number, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    setPlaying(false);
    showTime(Math.min(1, Math.max(0, ratio)) * clipLength);
  };

  const startScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    scrubTo(event.clientX, event.currentTarget);
  };

  const moveScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.buttons !== 1) return;
    scrubTo(event.clientX, event.currentTarget);
  };

  const keyScrub = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.shiftKey ? 1 : 0.2;
    setPlaying(false);
    showTime(elapsedRef.current + (event.key === "ArrowRight" ? step : -step));
  };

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
          setError(`“${file.name}” bukan file gambar.`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          setError(`“${file.name}” lebih dari 25 MB.`);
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

  /* ------------------------------------------------------------------ undo */

  /** How long a slot change stays recoverable. */
  /** A restore point: the slots and framing as they were before a destructive change. */
  type SlotSnapshot = {
    photos: SlotList;
    transforms: Array<SlotTransform | null>;
    label: string;
  };

  const [history, setHistory] = useState<HistoryState<SlotSnapshot>>(() => emptyHistory());
  const historyRef = useRef<HistoryState<SlotSnapshot>>(history);
  historyRef.current = history;

  /**
   * Free object URLs that nothing references any more: not the slots on screen, not any
   * snapshot still in the undo or redo branch. This is what lets the history hold blobs
   * safely without leaking them.
   */
  const releaseUnreferenced = useCallback(
    (next: HistoryState<SlotSnapshot>, keep?: SlotList) => {
      // `keep` is the slot list that is about to be on screen. Undo pops the restored
      // snapshot off the history before React has painted it, so without this the blobs
      // being handed back would look unreferenced and get revoked.
      const inUse = urlsInUse(
        keep ?? photosRef.current,
        [...next.past, ...next.future].map((snapshot) => snapshot.photos),
      );
      for (const url of [...urlsRef.current]) {
        if (inUse.has(url)) continue;
        URL.revokeObjectURL(url);
        urlsRef.current = urlsRef.current.filter((entry) => entry !== url);
      }
    },
    [],
  );

  const applyHistory = useCallback(
    (next: HistoryState<SlotSnapshot>, keep?: SlotList) => {
      setHistory(next);
      releaseUnreferenced(next, keep);
    },
    [releaseUnreferenced],
  );

  /** Remember the current slots before a destructive change; a new edit drops redo. */
  const holdUndoPoint = useCallback(
    (label: string) => {
      const snapshot: SlotSnapshot = {
        photos: photosRef.current,
        transforms: stateRef.current.transforms,
        label,
      };
      applyHistory(pushSnapshot(historyRef.current, snapshot));
    },
    [applyHistory],
  );

  const restore = useCallback((snapshot: SlotSnapshot) => {
    setPhotos(snapshot.photos);
    setTransforms(snapshot.transforms);
    setResult(null);
    setExportError(null);
    setActive(0);
  }, []);

  const undoLast = useCallback(() => {
    const current: SlotSnapshot = {
      photos: photosRef.current,
      transforms: stateRef.current.transforms,
      label: historyRef.current.past.at(-1)?.label ?? "Perubahan slot",
    };
    const step = undoSnapshot(historyRef.current, current);
    if (!step) return;
    applyHistory(step.state, step.restored.photos);
    restore(step.restored);
  }, [applyHistory, restore]);

  const redoLast = useCallback(() => {
    const current: SlotSnapshot = {
      photos: photosRef.current,
      transforms: stateRef.current.transforms,
      label: historyRef.current.future.at(-1)?.label ?? "Perubahan slot",
    };
    const step = redoSnapshot(historyRef.current, current);
    if (!step) return;
    applyHistory(step.state, step.restored.photos);
    restore(step.restored);
  }, [applyHistory, restore]);

  /** ⌘Z / Ctrl+Z to undo, ⇧⌘Z / Ctrl+Shift+Z (or Ctrl+Y) to redo — never while typing. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (!event.metaKey && !event.ctrlKey) return;

      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        if (history.past.length === 0) return;
        event.preventDefault();
        undoLast();
        return;
      }
      if ((key === "z" && event.shiftKey) || key === "y") {
        if (history.future.length === 0) return;
        event.preventDefault();
        redoLast();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [history, undoLast, redoLast]);

  const removeAt = (index: number) => {
    if (!photosRef.current[index]) return;
    // The blob stays alive while the history holds it, so removing one photo is
    // undoable instead of forcing the visitor to pick it again.
    holdUndoPoint("Foto dihapus");
    setPhotos((current) => {
      const next: SlotList = [...current];
      next[index] = undefined;
      return next;
    });
    setPlaying(false);
    setError(null);
    setResult(null);
  };

  const clearAll = () => {
    if (photosRef.current.filter(Boolean).length === 0) return;
    holdUndoPoint("Semua foto dihapus");
    setPhotos([]);
    setTransforms([]);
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

  /**
   * Copy this workbench into the export queue: the blobs, the settings, and the pacing.
   * The blobs are re-fetched from their object URLs because the queue outlives the page.
   */
  const addToQueue = async () => {
    const filledPhotos = photos.filter(Boolean) as SlotPhoto[];
    if (filledPhotos.length === 0 || queueState === "saving") return;

    setQueueState("saving");
    setQueueError(null);
    try {
      const slots = await Promise.all(
        photos.map(async (photo) => {
          if (!photo) return null;
          const response = await fetch(photo.url);
          return { name: photo.name, blob: await response.blob() };
        }),
      );
      const job = makeQueueJob({
        templateId,
        title: `${appLabel} · Record #${templateId}`,
        presetId,
        width: exportSize.width,
        height: exportSize.height,
        slotCount: total,
        durationS: clipLength,
        pacing,
        fill: fit,
        transforms,
        quality,
        fps,
        slots,
      });
      if (!job) {
        setQueueState("idle");
        return;
      }
      const next = await saveQueueJob(job);
      setQueueCount(next.length);
      setQueueState("saved");
    } catch (caught) {
      console.error("[editor] queue save failed", caught);
      setQueueState("idle");
      setQueueError(
        caught instanceof Error
          ? caught.message
          : "Nggak bisa menyimpan ke antrean di browser ini.",
      );
    }
  };

  const exportVideo = async () => {
    if (photos.filter(Boolean).length === 0) return;

    const mime = pickRecorderMime();
    if (!mime) {
      setExportError("Browser ini nggak bisa merekam video. Coba Chrome, Edge, atau Safari 14.5+.");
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

    const qualityEdge =
      quality === "source"
        ? Math.min(2160, Math.max(480, Math.min(width ?? 1080, height ?? 1080)))
        : Number(quality);
    const outSize = sizeForShortEdge(aspect, qualityEdge);
    const spec = `${outSize.width}×${outSize.height} · ${fps} fps`;

    try {
      const out = document.createElement("canvas");
      out.width = outSize.width;
      out.height = outSize.height;
      const octx = out.getContext("2d");
      if (!octx) {
        setExportError("Nggak bisa bikin canvas export di browser ini.");
        setExporting(false);
        return;
      }

      const stream = out.captureStream(fps);
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: bitrateFor({ ...outSize, fps }),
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
            drawFrame(octx, clipLength - 0.02);
            resolve();
            return;
          }
          if (cancelledRef.current) {
            resolve();
            return;
          }
          drawFrame(octx, time);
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
        setExportError("Hasil rekamannya kosong. Coba lagi dengan foto lebih sedikit atau lebih kecil.");
        setExporting(false);
        return;
      }

      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      setResult({
        url,
        size: blob.size,
        ext: mime.includes("mp4") ? "mp4" : "webm",
        spec,
      });
      setExportProgress(1);
      elapsedRef.current = 0;
      setPlaying(false);
      renderStatic(active);
    } catch (caught) {
      console.error("[editor] export failed", caught);
      setExportError("Perekaman gagal di browser ini. Coba Chrome di desktop atau Android.");
    } finally {
      setExporting(false);
    }
  };

  /* ------------------------------------------------- settings in the URL hash */

  /**
   * Restore a recipe that a reload or a shared link carried. Runs once on mount,
   * because the hash is only readable in the browser — reading it during render
   * would make the server and client disagree. Photos never travel; a schedule and
   * a look do.
   */
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;

    const shared = decodeShareState(window.location.hash);
    if (!shared) return;

    let applied = false;
    if (shared.presetId && PRESETS.some((preset) => preset.id === shared.presetId)) {
      setPresetId(shared.presetId as PresetId);
      applied = true;
    }
    if (shared.fit) {
      setFit(shared.fit);
      applied = true;
    }
    if (shared.quality) {
      setQuality(shared.quality);
      applied = true;
    }
    if (shared.fps) {
      setFps(shared.fps);
      applied = true;
    }
    if (shared.transforms) {
      setTransforms(shared.transforms);
      applied = true;
    }
    if (shared.pacing && shared.pacing.length === total) {
      setPacing(shared.pacing);
      // A shared schedule is a choice already made: the source lookup must not
      // replace it under the visitor's feet.
      pacingTouchedRef.current = true;
      applied = true;
    }
    if (applied) setShareRestored(true);
  }, [total]);

  /** Keep the hash in step with what is on screen, without spamming history. */
  useEffect(() => {
    if (!restoredRef.current) return;
    const timer = window.setTimeout(() => {
      const hash = encodeShareState({
        pacing,
        presetId,
        fit,
        quality,
        fps,
        transforms,
      });
      const next = `${window.location.pathname}${window.location.search}${hash}`;
      if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(null, "", next);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [pacing, presetId, fit, quality, fps, transforms]);

  const copySettingsLink = async () => {
    const hash = encodeShareState({ pacing, presetId, fit, quality, fps, transforms });
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else {
        const area = document.createElement("textarea");
        area.value = url;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      setShareCopied(false);
    }
  };

  /** A record with fewer slots must never leave the keyboard pointing past the end. */
  useEffect(() => {
    setFocusIndex((current) => Math.min(current, total - 1));
  }, [total]);

  /* --------------------------------------------------- pacing from the source */

  useEffect(() => {
    if (!sourceTiming || total < 2) return;
    let alive = true;
    setTimingState("loading");
    fetch(`/api/timing/${encodeURIComponent(templateId)}`, {
      headers: { accept: "application/json" },
    })
      .then(async (response) => (response.ok ? ((await response.json()) as unknown) : null))
      .then((payload) => {
        if (!alive) return;
        const timing = (payload as {
          timing?: { durations?: unknown };
          source?: unknown;
        } | null)?.timing;
        const durations = timing?.durations;
        const reported = (payload as { source?: unknown } | null)?.source;
        const origin: "store" | "scrape" | "page" =
          reported === "store" ? "store" : reported === "scrape" ? "scrape" : "page";
        const usable =
          Array.isArray(durations) && durations.length >= 2 && durations.length === total;
        // A schedule we did not type never overwrites one the visitor typed.
        if (usable && !pacingTouchedRef.current) {
          setPacing(durations as number[]);
          setTimingOrigin(origin);
          setTimingState("source");
          return;
        }
        setTimingOrigin(null);
        setTimingState("none");
      })
      .catch(() => {
        if (alive) setTimingState("none");
      });
    return () => {
      alive = false;
    };
  }, [sourceTiming, templateId, total]);

  /* --------------------------------------------------------------- pacing */

  /** Start editing from whatever is on screen, so typing tweaks rather than resets. */
  const editSlotSeconds = (index: number, seconds: number) => {
    pacingTouchedRef.current = true;
    // Clearing the field or typing a zero must not snap the slot to its minimum.
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const next = plan.slotDurations.slice();
    next[index] = seconds;
    setPacing(next);
    setResult(null);
    setExportError(null);
  };

  const resetPacing = () => {
    pacingTouchedRef.current = true;
    setPacing(null);
    setResult(null);
    setExportError(null);
  };

  /* ------------------------------------------------------------- slot keys */

  /**
   * Walk the slot strip from the keyboard: arrows move by one cell (the grid is
   * three wide), Home/End jump to the ends. Moving also parks the playhead, so the
   * framing panel below follows the tile the visitor landed on instead of whatever
   * frame the loop happened to be drawing.
   */
  const slotKey = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const next =
      event.key === "ArrowRight"
        ? index + 1
        : event.key === "ArrowLeft"
          ? index - 1
          : event.key === "ArrowDown"
            ? index + SLOT_COLUMNS
            : event.key === "ArrowUp"
              ? index - SLOT_COLUMNS
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? total - 1
                  : null;
    if (next === null) return;
    event.preventDefault();
    const target = Math.max(0, Math.min(total - 1, next));
    setFocusIndex(target);
    setPlaying(false);
    setActive(target);
    tileRefs.current[target]?.focus();
  };

  /* ------------------------------------------------------------------- ui */

  const filled = photos.filter(Boolean).length;
  const slots = Array.from({ length: total }, (_, index) => photos[index]);
  const fileName = `persona-${templateId}-preview`;

  return (
    <div className="rounded-xl border border-line bg-paper shadow-card">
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

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper-dim px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
            Workbench foto
          </span>
          <span className="tag bg-paper">
            {slotCount === null ? "jumlah slot n/a" : `${total} slot`}
          </span>
          <span className="tag bg-ink text-paper">{clipLength.toFixed(1)}s</span>
          <span className="tag bg-paper">{presetById(presetId).name}</span>
          {plan.custom ? <span className="tag bg-paper">pacing manual</span> : null}
        </div>
        <span className="text-[10.5px] text-ink-mute">
          di perangkatmu · nggak ada yang diunggah
        </span>
      </div>

      {/* ------------------------------------------------------- hand-off */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-accent/[0.06] px-3 py-2">
        <p className="max-w-[62ch] text-[11.5px] leading-relaxed text-ink-soft">
          Template aslinya pakai transisi, teks, dan keyframe yang{" "}
          <strong>nggak pernah dipublikasikan</strong> CapCut/Alight — jadi workbench ini
          menyusun versi Persona dari fotomu. Buat efek aslinya, buka template di app-nya.
        </p>
        <a
          href={sourceEditorUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="btn btn-sm btn-primary"
        >
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.8} />
          Buka template aslinya
        </a>
      </div>

      <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-12">
        {/* ------------------------------------------------------------ stage */}
        <div className="lg:col-span-7">
          <div
            role="group"
            aria-label="Preview workbench foto"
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
              "relative mx-auto overflow-hidden rounded-xl border border-line bg-ink",
              dragging && "ring-2 ring-accent ring-offset-2",
            )}
            style={{ maxWidth: `calc(70vh * ${aspect})` }}
          >
            <canvas
              ref={canvasRef}
              width={size.width}
              height={size.height}
              className="block h-auto w-full"
              aria-label={`Preview ${total} slot pada ${ratio ?? "rasio sumber"}`}
            />

            <div className="pointer-events-none absolute left-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-paper/90 px-1.5 text-[11px] font-bold text-ink backdrop-blur">
              {active + 1}/{total}
            </div>

            {filled === 0 ? (
              <div className="absolute inset-0 grid place-items-center bg-paper/70 px-4">
                <button
                  type="button"
                  onClick={() => openPicker(null)}
                  className="btn btn-sm btn-primary"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={2.4} />
                  Pilih foto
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
                  {playing ? "Jeda" : "Putar"}
                </button>
                <button
                  type="button"
                  onClick={() => setFit(fit === "fill" ? "fit" : "fill")}
                  className="btn btn-sm btn-paper"
                  aria-pressed={fit === "fit"}
                >
                  <Crop className="h-3.5 w-3.5" strokeWidth={2.4} />
                  {fit === "fill" ? "Isi" : "Pas"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => openPicker(active)}
                className="btn btn-sm btn-paper"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={2.4} />
                Ganti
              </button>
            </div>

            {exporting ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/75 px-4 text-paper">
                <div className="w-full max-w-xs text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin" strokeWidth={3} />
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em]">
                    Merekam {Math.round(exportProgress * 100)}%
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper/25">
                    <div
                      className="h-full bg-yellow"
                      style={{ width: `${Math.round(exportProgress * 100)}%` }}
                    />
                  </div>
                  <button type="button" onClick={cancelExport} className="btn btn-sm btn-paper mt-3">
                    Batalkan
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Posisi di timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(clipLength * 10) / 10}
              aria-valuenow={Math.round(timeS * 10) / 10}
              aria-valuetext={`${formatClock(timeS)} dari ${formatClock(clipLength)}`}
              onPointerDown={startScrub}
              onPointerMove={moveScrub}
              onKeyDown={keyScrub}
              className="relative h-4 flex-1 cursor-pointer touch-none rounded-xl border border-line bg-paper focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-ink"
            >
              <div ref={barRef} className="h-full bg-ink" style={{ width: "0%" }} />
            </div>
            <span className="font-mono text-[9px] tabular-nums text-ink/70">
              {formatClock(timeS)}/{formatClock(clipLength)}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10.5px] text-ink-mute">
              <span aria-live="polite">
                {filled}/{total} terisi · mode {fit === "fill" ? "isi" : "pas"} ·{" "}
                {durationS ? `${durationS.toFixed(1)}s durasi` : `${clipLength.toFixed(1)}s klip`}
              </span>
              <span className="sr-only">
                {" "}
                Pakai panah kiri, kanan, atas, bawah untuk pindah slot; Home dan End ke ujung.
              </span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => openPicker(null)} className="btn btn-sm btn-paper">
                <ImagePlus className="h-3.5 w-3.5" strokeWidth={2.4} />
                Tambah foto
              </button>
              {filled > 0 ? (
                <button type="button" onClick={clearAll} className="btn btn-sm btn-paper">
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={2.4} />
                  Hapus semua
                </button>
              ) : null}
            </div>
          </div>

          {history.past.length > 0 || history.future.length > 0 ? (
            <div
              role="status"
              className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink bg-paper-dim px-2.5 py-1.5"
            >
              <p className="text-[10.5px] leading-relaxed text-ink-soft">
                {history.past.length > 0
                  ? `${history.past.at(-1)?.label ?? "Perubahan slot"} · ${history.past.length} langkah bisa dibatalkan`
                  : "Nggak ada yang bisa dibatalkan lagi"}
                {history.future.length > 0 ? ` · ${history.future.length} bisa diulang` : ""}
              </p>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={undoLast}
                  disabled={history.past.length === 0}
                  className="btn btn-sm btn-paper disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={2.8} />
                  Urungkan
                  <span className="ml-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-ink/45">
                    ⌘Z
                  </span>
                </button>
                <button
                  type="button"
                  onClick={redoLast}
                  disabled={history.future.length === 0}
                  className="btn btn-sm btn-paper disabled:opacity-40"
                >
                  <RotateCw className="h-3 w-3" strokeWidth={2.8} />
                  Ulangi
                  <span className="ml-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-ink/45">
                    ⇧⌘Z
                  </span>
                </button>
              </div>
            </div>
          ) : null}
          {previewUrl ? (
            <figure className="mt-3 overflow-hidden rounded-xl border border-line bg-paper">
              <div className="flex items-center justify-between gap-2 border-b border-line bg-paper-dim px-3 py-1.5">
                <figcaption className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-mute">
                  Template asli · preview sumbernya
                </figcaption>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-mute">
                  referensi
                </span>
              </div>
              <video
                src={previewUrl}
                controls
                loop
                playsInline
                muted
                preload="none"
                aria-label={`Preview template asli ${appLabel}`}
                className="w-full bg-ink"
                style={{ aspectRatio: String(aspect) }}
              />
              <p className="border-t border-line px-3 py-1.5 text-[10.5px] leading-relaxed text-ink-mute">
                Foto placeholder template ini sudah menempel di video — bandingkan irama dan
                urutannya, lalu susun fotomu di canvas atas.
              </p>
            </figure>
          ) : null}
        </div>

        {/* ------------------------------------------------------------ slots */}
        <div className="lg:col-span-5">
          <ul
            aria-label={`Slot foto — ${filled} dari ${total} terisi`}
            className={cn(
              // Four columns on a phone keeps a 27-slot strip from running ten rows
              // down the page, and past twelve slots the strip scrolls instead of
              // pushing the export controls off the screen.
              "grid grid-cols-4 gap-2 sm:grid-cols-3",
              total > 12 && "max-h-[19rem] overflow-y-auto overscroll-contain pr-1",
            )}
          >
            {slots.map((photo, index) => (
              <li key={index}>
                <div
                  className={cn(
                    "relative aspect-square overflow-hidden border border-line",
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
                        aria-label={`Hapus foto dari slot ${index + 1}`}
                        className="absolute right-0.5 top-0.5 grid h-7 w-7 place-items-center rounded-xl border border-line bg-paper transition-colors hover:bg-coral focus-visible:outline-offset-[-3px] sm:h-6 sm:w-6"
                      >
                        <X className="h-3 w-3" strokeWidth={3} />
                      </button>
                      <button
                        ref={(node) => {
                          tileRefs.current[index] = node;
                        }}
                        type="button"
                        tabIndex={index === focusIndex ? 0 : -1}
                        onClick={() => openPicker(index)}
                        onFocus={() => setFocusIndex(index)}
                        onKeyDown={(event) => slotKey(event, index)}
                        aria-label={`Ganti foto di slot ${index + 1}`}
                        className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full border border-line bg-paper transition-colors hover:bg-blue focus-visible:outline-offset-[-3px] sm:h-6 sm:w-6"
                      >
                        <Pencil className="h-3 w-3" strokeWidth={3} />
                      </button>
                    </>
                  ) : (
                    <button
                      ref={(node) => {
                        tileRefs.current[index] = node;
                      }}
                      type="button"
                      tabIndex={index === focusIndex ? 0 : -1}
                      onClick={() => openPicker(index)}
                      onFocus={() => setFocusIndex(index)}
                      onKeyDown={(event) => slotKey(event, index)}
                      aria-label={`Tambah foto ke slot ${index + 1}`}
                      className="grid h-full w-full place-items-center transition-colors hover:bg-paper focus-visible:outline-offset-[-3px]"
                    >
                      <ImagePlus className="h-5 w-5 text-ink/55" strokeWidth={2.4} />
                    </button>
                  )}
                  <span className="pointer-events-none absolute bottom-0 left-0 grid h-5 min-w-5 place-items-center rounded-tr-lg bg-paper/90 px-1 text-[9px] font-bold backdrop-blur">
                    {index + 1}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {total > 12 ? (
            <p className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-ink/45">
              {total} slot · geser daftar di dalam kotak untuk lihat sisanya
            </p>
          ) : null}

          <div className="mt-3 rounded-xl border border-line bg-paper-dim px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
                Bingkai · slot {active + 1}
              </p>
              <button
                type="button"
                onClick={resetFraming}
                className="font-mono text-[9px] uppercase tracking-[0.1em] underline decoration-2 underline-offset-2"
              >
                Reset
              </button>
            </div>
            {photos[active] ? (
              <div className="mt-1.5 space-y-1.5">
                {([
                  ["Zoom", "zoom", 1, 2.5],
                  ["X", "offsetX", -0.5, 0.5],
                  ["Y", "offsetY", -0.5, 0.5],
                ] as const).map(([label, key, min, max]) => (
                  <label key={key} className="flex items-center gap-2">
                    <span className="w-9 font-mono text-[9px] uppercase tracking-[0.1em]">
                      {label}
                    </span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={0.01}
                      value={activeFraming[key]}
                      onChange={(event) => patchFraming({ [key]: Number(event.target.value) })}
                      aria-label={`${label} for slot ${active + 1}`}
                      className="h-1.5 flex-1 cursor-pointer accent-[#6C5CE7]"
                    />
                    <span className="w-9 text-right font-mono text-[9px] tabular-nums text-ink/60">
                      {activeFraming[key].toFixed(2)}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/60">
                Masukkan foto ke slot ini buat atur bingkainya.
              </p>
            )}
          </div>

          {error ? (
            <p
              role="alert"
              className="mt-2 rounded-xl border border-line bg-coral px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.1em]"
            >
              {error}
            </p>
          ) : null}

          <div className="mt-3 rounded-xl border border-line bg-paper-dim px-2.5 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
              Render engine v1 · preset
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label="Preset render">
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
                      "rounded-xl border border-line px-2 py-1.5 text-left font-mono text-[9px] font-bold uppercase tracking-[0.1em] transition-transform hover:-translate-y-0.5",
                      selected ? "bg-ink text-paper" : "bg-paper",
                    )}
                  >
                    {preset.name}
                    <span
                      aria-hidden="true"
                      className="mt-1 block h-1 w-full border border-line"
                      style={{ backgroundColor: selected ? preset.accent : "#ECEEF2" }}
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

          <div className="mt-3 rounded-xl border border-line bg-paper-dim px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
                Pacing per slot
              </p>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink/60">
                {plan.durationS.toFixed(1)}s total
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-ink-mute">
              {timingState === "source"
                ? timingOrigin === "store"
                  ? "Angka ini datang dari hasil scrape yang diunggah lewat admin — irama aslinya, bukan bagi rata. Boleh diubah."
                  : timingOrigin === "scrape"
                    ? "Angka ini datang dari hasil scrape struktur project template ini — irama aslinya, bukan bagi rata. Boleh diubah."
                    : "Angka ini dibaca dari struktur di halaman sumbernya — irama aslinya, bukan bagi rata. Boleh diubah."
                : timingState === "loading" || timingState === "idle"
                  ? "Lagi cek apakah halaman sumbernya menerbitkan timing per slot…"
                  : "Halaman sumbernya nggak menerbitkan timing per slot, jadi angka ini bagi rata. Samakan dengan irama preview di bawah canvas kalau mau lebih mirip."}
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5 min-[380px]:grid-cols-4">
              {plan.slotDurations.map((seconds, index) => (
                <label key={index} className="block">
                  <input
                    type="number"
                    min={MIN_SLOT_S}
                    max={MAX_SLOT_S}
                    step={0.1}
                    inputMode="decimal"
                    value={Number(seconds.toFixed(2))}
                    onChange={(event) => editSlotSeconds(index, Number(event.target.value))}
                    aria-label={`Durasi slot ${index + 1} dalam detik`}
                    className="h-8 w-full rounded-lg border border-line bg-paper px-1 text-center font-mono text-[10px] tabular-nums"
                  />
                  <span className="mt-0.5 block text-center font-mono text-[8px] uppercase tracking-[0.08em] text-ink/45">
                    slot {index + 1}
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={resetPacing}
                disabled={!plan.custom}
                className="btn btn-sm btn-paper disabled:opacity-50"
              >
                Ratakan lagi
              </button>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-ink/45">
                {MIN_SLOT_S}s–{MAX_SLOT_S}s per slot · maks {MAX_CLIP_S}s
              </span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl border border-dashed border-line px-2.5 py-1.5">
            <p className="text-[10px] leading-relaxed text-ink-mute">
              {shareRestored
                ? "Setelan ini dibuka dari tautan — pacing, preset, dan bingkai ikut. Fotonya tetap di perangkatmu."
                : "Pacing, preset, dan bingkai ikut tersimpan di tautan halaman ini, jadi refresh atau kirim ke orang lain nggak menghapus setelanmu."}
            </p>
            <button
              type="button"
              onClick={copySettingsLink}
              aria-live="polite"
              className="btn btn-sm btn-paper shrink-0"
            >
              <Link2 className="h-3 w-3" strokeWidth={2.8} />
              {shareCopied ? "Tautan disalin" : "Salin tautan setelan"}
            </button>
          </div>

          <div className="mt-3 rounded-xl border border-line px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Res</span>
                {(["720", "1080", "source"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={quality === option}
                    onClick={() => {
                      setQuality(option);
                      setResult(null);
                    }}
                    className={cn(
                      "rounded-xl border border-line px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase",
                      quality === option ? "bg-ink text-paper" : "bg-paper",
                    )}
                  >
                    {option === "source" ? "Asli" : `${option}p`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em]">FPS</span>
                {([30, 60] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={fps === option}
                    onClick={() => {
                      setFps(option);
                      setResult(null);
                    }}
                    className={cn(
                      "rounded-xl border border-line px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase",
                      fps === option ? "bg-ink text-paper" : "bg-paper",
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/60">
              {exportSize.width}×{exportSize.height} · {fps} fps · MP4 (cadangan WebM)
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-ink-mute">
              {filled > 0
                ? `Perkiraan hasil: ${describeExportBudget({ ...exportSize, fps }, clipLength)} — target bitrate recorder, hasil aslinya bisa sedikit beda.`
                : describeExportBudget({ ...exportSize, fps }, 0)}
            </p>
            {isHeavyExport({ ...exportSize, fps }, clipLength) && filled > 0 ? (
              <p className="mt-1 text-[10px] font-semibold leading-relaxed text-ink">
                File-nya besar buat direkam di HP. Kalau macet, turunkan Res ke 720p atau FPS ke 30.
              </p>
            ) : null}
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
            {exporting ? `Merekam ${Math.round(exportProgress * 100)}%` : "Export video preview"}
          </button>

          <button
            type="button"
            onClick={addToQueue}
            disabled={filled === 0 || queueState === "saving"}
            className="btn btn-paper mt-2 w-full disabled:opacity-60"
          >
            {queueState === "saving" ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
            ) : (
              <ListPlus className="h-4 w-4" strokeWidth={2.8} />
            )}
            {queueState === "saving" ? "Menyimpan ke antrean…" : "Tambah ke antrean"}
          </button>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-mute">
            {queueState === "saved" ? "Tersimpan. " : ""}
            Isi template lain, tambahkan lagi, lalu rekam semuanya berurutan di{" "}
            <Link href="/antrean" className="underline decoration-dotted underline-offset-2">
              antrean
            </Link>
            {queueCount > 0 ? ` (${queueCount}/${MAX_QUEUE_JOBS} klip menunggu)` : ""}. Antrean
            disimpan di browser ini saja.
          </p>

          {queueError ? (
            <p
              role="alert"
              className="mt-2 rounded-xl border border-line bg-coral px-2 py-1.5 text-[11px] leading-relaxed"
            >
              {queueError}
            </p>
          ) : null}

          {exportError ? (
            <p
              role="alert"
              className="mt-2 rounded-xl border border-line bg-coral px-2 py-1.5 text-[11px] leading-relaxed"
            >
              {exportError}
            </p>
          ) : null}

          {result ? (
            <div className="mt-2 rounded-xl border border-line bg-green px-3 py-2.5">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
                Klip siap · {formatBytes(result.size)} · {result.ext.toUpperCase()}
              </p>
              <a
                href={result.url}
                download={`${fileName}.${result.ext}`}
                className="btn btn-sm btn-paper mt-2 w-full"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2.4} />
                Simpan {fileName}.{result.ext}
              </a>
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/70">
                {presetById(presetId).name} · {total} slot · {clipLength.toFixed(1)}s · potong {fit}
              </p>
              <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/70">
                {result.spec} · {quality === "source" ? "resolusi asli" : quality === "1080" ? "1080p" : "720p"}
              </p>
            </div>
          ) : null}

          <div className="mt-3 rounded-xl border border-line bg-blue px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.2} />
              Export ini apa
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">
              Fotomu, jumlah slot record ini, rasio, dan durasinya, digambar oleh{" "}
              <strong>render engine kami sendiri</strong> dengan preset{" "}
              <strong>{presetById(presetId).name}</strong> ({transitionLabel(plan)}). Ini bukan
              transisi asli template {appLabel} — itu cuma ada di project sumbernya — dan nggak
              ada file yang diunggah.
            </p>
            <p className="mt-2 text-[10.5px] text-ink-mute">
              Record #{templateId} · {playing ? "memutar" : exporting ? "merekam" : "siap"}
            </p>
            <a
              href={sourceEditorUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-sm btn-paper mt-2.5 w-full"
            >
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.4} />
              Buka editor asli di sumbernya
            </a>
            <p className="mt-1 font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-ink/70">
              Transisi asli + render HD terjadi di sana, dengan slot foto yang sama.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
