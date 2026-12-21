"use client";

/**
 * Canvas painter for the Persona Render Engine.
 *
 * `frameAt()` decides what is on screen; this file only translates the op list
 * into 2D canvas calls. Keeping the split means the schedule is testable in
 * Node while the browser does the pixel work.
 */

import type { DrawOp, Frame, Rect } from "./engine";

export type Paintable = CanvasImageSource;

function fontFor(op: Extract<DrawOp, { kind: "text" }>): string {
  const family =
    op.family === "mono"
      ? "ui-monospace, SFMono-Regular, Menlo, monospace"
      : "system-ui, -apple-system, Segoe UI, sans-serif";
  return `${op.weight} ${Math.round(op.size)}px ${family}`;
}

function clipTo(ctx: CanvasRenderingContext2D, clip: Rect) {
  ctx.beginPath();
  ctx.rect(clip.x, clip.y, Math.max(0, clip.w), Math.max(0, clip.h));
  ctx.clip();
}

export function paintScene(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  images: Array<Paintable | null | undefined>,
): void {
  ctx.save();
  ctx.textBaseline = "middle";

  for (const op of frame.ops) {
    switch (op.kind) {
      case "fill": {
        ctx.globalAlpha = op.alpha;
        ctx.fillStyle = op.color;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        break;
      }
      case "rect": {
        ctx.globalAlpha = op.alpha;
        ctx.fillStyle = op.color;
        ctx.fillRect(op.x, op.y, op.w, op.h);
        break;
      }
      case "image": {
        const source = images[op.slot];
        if (!source) break;
        ctx.globalAlpha = op.alpha;
        if (op.clip) {
          ctx.save();
          clipTo(ctx, op.clip);
          ctx.drawImage(source, op.x, op.y, op.w, op.h);
          ctx.restore();
        } else {
          ctx.drawImage(source, op.x, op.y, op.w, op.h);
        }
        break;
      }
      case "text": {
        ctx.globalAlpha = op.alpha;
        ctx.fillStyle = op.color;
        ctx.font = fontFor(op);
        ctx.textAlign = op.align;
        ctx.fillText(op.text, op.x, op.y);
        break;
      }
      default:
        break;
    }
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}
