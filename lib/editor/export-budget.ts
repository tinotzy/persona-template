/**
 * How big the exported clip will be, worked out before the recorder starts.
 *
 * The workbench records with `MediaRecorder` at a bitrate derived from the output
 * pixels and the frame rate. That number was a magic expression inline in the
 * component, so the UI could not tell the visitor what they were about to produce.
 * It lives here instead: the recorder and the estimate read the same function, which
 * keeps the promise honest — the figure shown is the figure requested, not a guess.
 *
 * A real encoder undershoots on static frames and adds container overhead, so the
 * label stays "perkiraan" and the number stays an estimate of the *target* bitrate.
 */

/** Bits per pixel per frame the engine asks for: 0.09 ≈ 9% of raw, a good h.264 target. */
export const BITS_PER_PIXEL = 0.09;

/** Above this an export is worth a warning on a phone. */
export const HEAVY_EXPORT_BYTES = 60 * 1024 * 1024;

export interface ExportSize {
  width: number;
  height: number;
  fps: number;
}

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** Target bitrate in bits per second for an output size. */
export function bitrateFor({ width, height, fps }: ExportSize): number {
  const bits = finite(width) * finite(height) * finite(fps) * BITS_PER_PIXEL;
  return bits > 0 ? Math.round(bits) : 0;
}

/** Target bitrate in megabits per second, rounded to one decimal. */
export function megabitsPerSecond(spec: ExportSize): number {
  return Math.round((bitrateFor(spec) / 1_000_000) * 10) / 10;
}

/** Target size in bytes for a clip of `seconds`. Zero for a clip with no length. */
export function estimateExportBytes(spec: ExportSize, seconds: number): number {
  const duration = finite(seconds);
  if (duration <= 0) return 0;
  return Math.round((bitrateFor(spec) / 8) * duration);
}

/** `3.4 MB`, `820 kB`, `1.2 GB` — bytes a person can read, dots not commas. */
export function formatBytes(bytes: number): string {
  const value = finite(bytes);
  if (value <= 0) return "—";
  if (value < 1000) return `${Math.round(value)} B`;
  if (value < 1_000_000) return `${Math.round(value / 1000)} kB`;
  if (value < 1_000_000_000) {
    const mb = value / 1_000_000;
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }
  const gb = value / 1_000_000_000;
  return `${gb < 10 ? gb.toFixed(1) : Math.round(gb)} GB`;
}

/** The one line the workbench prints above the export button. */
export function describeExportBudget(spec: ExportSize, seconds: number): string {
  const bytes = estimateExportBytes(spec, seconds);
  if (bytes <= 0) return "Pilih foto dulu buat lihat perkiraan ukuran file.";
  return `≈ ${formatBytes(bytes)} · ${megabitsPerSecond(spec)} Mbps · ${spec.width}×${spec.height}`;
}

/** True when the estimate is big enough to be worth a warning on a phone. */
export function isHeavyExport(spec: ExportSize, seconds: number): boolean {
  return estimateExportBytes(spec, seconds) > HEAVY_EXPORT_BYTES;
}
