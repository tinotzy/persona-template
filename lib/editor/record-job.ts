/**
 * Recording a queued job without the workbench being open.
 *
 * The workbench's own export draws from `stateRef` and a canvas it shows on screen. A queued
 * job has none of that: it carries the template identity, the settings and the photo blobs,
 * so the same painter can be driven here — `frameAt` + `paintScene` against an off-screen
 * canvas — which is exactly what the on-screen export does, only sourced from the job.
 *
 * Everything in this module touches the DOM, so it is browser-only.
 */

import { bitrateFor } from "@/lib/editor/export-budget";
import type { QueueJob } from "@/lib/editor/export-queue";
import { planOf, frameAt, type FrameEnv, type PresetId } from "@/lib/render/engine";
import { paintScene } from "@/lib/render/paint";

const MIME_CANDIDATES = [
  'video/mp4;codecs="avc1.42E01E"',
  "video/mp4",
  'video/webm;codecs="vp9"',
  "video/webm",
];

/** The first container this browser can actually record, `null` when it cannot. */
export function pickRecorderMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return null;
}

/** The plan the job was set up with, rebuilt from the numbers it carries. */
export function jobPlan(job: QueueJob) {
  return planOf(job.presetId as PresetId, {
    slotCount: job.slotCount,
    durationS: job.durationS,
    slotDurations: job.pacing,
  });
}

/** Decode every blob into an image the painter can draw; missing slots stay `null`. */
export async function loadJobImages(job: QueueJob): Promise<Array<HTMLImageElement | null>> {
  return Promise.all(
    job.slots.map(async (slot) => {
      if (!slot?.blob) return null;
      const url = URL.createObjectURL(slot.blob);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      } catch {
        return null;
      } finally {
        // The decoded bitmap is already in memory; the object URL is not needed after this.
        URL.revokeObjectURL(url);
      }
    }),
  );
}

export interface RecordedJob {
  blob: Blob;
  ext: "mp4" | "webm";
  width: number;
  height: number;
  spec: string;
}

export interface RecordJobOptions {
  onProgress?: (fraction: number) => void;
  signal?: { cancelled: boolean };
}

/**
 * Record one job end to end. Mirrors the on-screen recorder: same canvas capture, same
 * bitrate function, same length. Resolves with the clip, or rejects with a message that is
 * safe to show the visitor.
 */
export async function recordJob(
  job: QueueJob,
  { onProgress, signal }: RecordJobOptions = {},
): Promise<RecordedJob> {
  const mime = pickRecorderMime();
  if (!mime) {
    throw new Error("Browser ini nggak bisa merekam video. Coba Chrome, Edge, atau Safari 14.5+.");
  }

  const images = await loadJobImages(job);
  const filled = images.filter(Boolean).length;
  if (filled === 0) throw new Error("Fotonya nggak bisa dibaca lagi. Isi ulang template ini.");

  const { width, height } = job;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Nggak bisa bikin canvas export di browser ini.");

  const plan = jobPlan(job);
  const clipLength = plan.durationS;
  const env: FrameEnv = {
    width,
    height,
    slotCount: job.slotCount,
    durationS: clipLength,
    slotDurations: plan.custom ? plan.slotDurations : null,
    fill: job.fill,
    images: images.map((image) =>
      image ? { width: image.naturalWidth || image.width, height: image.naturalHeight || image.height } : null,
    ),
    presetId: job.presetId as PresetId,
    seed: job.templateId,
    transforms: job.transforms,
  };

  const stream = canvas.captureStream(job.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: bitrateFor({ width, height, fps: job.fps }),
  });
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
      if (time >= clipLength || signal?.cancelled) {
        paintScene(ctx, frameAt(env, Math.min(clipLength - 0.02, time)), images);
        resolve();
        return;
      }
      paintScene(ctx, frameAt(env, time), images);
      onProgress?.(Math.min(0.99, time / clipLength));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  recorder.stop();
  await finished;
  stream.getTracks().forEach((track) => track.stop());

  const blob = new Blob(chunks, { type: mime });
  if (blob.size === 0) {
    throw new Error("Hasil rekamannya kosong. Coba lagi dengan foto lebih sedikit atau lebih kecil.");
  }

  return {
    blob,
    ext: mime.includes("mp4") ? "mp4" : "webm",
    width,
    height,
    spec: `${width}×${height} · ${job.fps} fps`,
  };
}

/** Slug safe for a file name, so a queue of three clips does not collide. */
export function jobFileName(job: QueueJob): string {
  const base = `persona-${job.templateId}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-");
  return `${base}-${job.quality === "source" ? "source" : job.quality}p-${job.fps}fps`;
}

/** Hand a finished clip to the browser's download flow. */
export function downloadRecorded(recorded: RecordedJob, job: QueueJob): void {
  const url = URL.createObjectURL(recorded.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${jobFileName(job)}.${recorded.ext}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the download a moment to start before the URL disappears.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
