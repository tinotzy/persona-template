/**
 * Deterministic cover posters.
 *
 * The upstream index serves real WebP covers, but those files can 404, be
 * blocked, or be unreachable. Instead of showing an empty tile we draw a
 * designed poster from the record's own metadata (title, app, ratio, slots,
 * runtime) — same idea as `make_svg()` in the scraper, re-done in the site's
 * own Neo-Brutalist palette so a fallback still looks intentional.
 *
 * Pure string generation: no DOM, no network, safe on server and client.
 */

export interface PosterInput {
  id: string;
  title: string;
  app: "capcut" | "alight-motion" | string | null;
  ratio: string | null;
  slots: number | null;
  durationS: number | null;
}

const PALETTE = ["#FFD928", "#9CCBFF", "#FF8D7A", "#B7E29B"] as const;
const INK = "#151515";
const PAPER = "#F5F0E6";

function hash(seed: string): number {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function aspectFromRatio(ratio: string | null): number {
  if (ratio) {
    const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(ratio.trim());
    if (match) {
      const a = Number(match[1]);
      const b = Number(match[2]);
      if (a > 0 && b > 0) return a / b;
    }
  }
  return 9 / 16;
}

function wrapTitle(title: string, perLine: number, maxLines = 3): string[] {
  const words = title.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (trial.length <= perLine) {
      current = trial;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);

  if (lines.length === 0) return ["TEMPLATE"];
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < title.length) {
      lines[maxLines - 1] = `${lines[maxLines - 1]!.slice(0, Math.max(1, perLine - 1))}…`;
    }
  }
  return lines.map((line) => line.toUpperCase());
}

/** Square-ish poster bounds for a ratio. */
export function posterSize(ratio: string | null): { width: number; height: number } {
  const width = 720;
  const aspect = Math.min(3, Math.max(0.3, aspectFromRatio(ratio)));
  const height = Math.round(Math.min(Math.max(width / aspect, 405), 1600));
  return { width, height };
}

export function posterSvg(input: PosterInput): string {
  const { width: W, height: H } = posterSize(input.ratio);
  const background = PALETTE[hash(input.id) % PALETTE.length]!;
  const label = input.app === "capcut" ? "CAPCUT" : input.app === "alight-motion" ? "ALIGHT MOTION" : "TEMPLATE";

  const fontSize = Math.round(Math.min(W, H) * 0.088);
  const perLine = Math.max(8, Math.floor(W / (fontSize * 0.62)));
  const lines = wrapTitle(input.title || "Untitled template", perLine);
  const lineHeight = Math.round(fontSize * 1.02);
  const titleTop = H - 150 - lineHeight * (lines.length - 1);

  const chipWidth = label.length * 13 + 40;
  const facts = [
    input.ratio ?? "ratio n/a",
    input.slots === null ? "slots n/a" : `${input.slots} slots`,
    input.durationS === null ? "run n/a" : `${Math.round(input.durationS)}s`,
  ].join(" · ");

  const hatch = Array.from({ length: 5 }, (_, index) => {
    const x = W - 210 + index * 36;
    return `<line x1="${x}" y1="40" x2="${x + 70}" y2="150" stroke="${INK}" stroke-width="7" opacity=".18"/>`;
  }).join("");

  const tspans = lines
    .map(
      (line, index) =>
        `<tspan x="${W / 2}" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">
<rect width="${W}" height="${H}" fill="${background}"/>
${hatch}
<rect x="28" y="28" width="${chipWidth}" height="46" fill="${INK}"/>
<text x="48" y="59" font-family="ui-monospace,monospace" font-size="21" font-weight="700" fill="${PAPER}" letter-spacing="2">${escapeXml(label)}</text>
<rect x="28" y="${H - 92}" width="${W - 56}" height="62" fill="${PAPER}" stroke="${INK}" stroke-width="6"/>
<text x="52" y="${H - 51}" font-family="ui-monospace,monospace" font-size="22" font-weight="700" fill="${INK}" letter-spacing="1">${escapeXml(facts)}</text>
<text text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="${fontSize}" font-weight="900" fill="${INK}" y="${titleTop}" letter-spacing="-1">${tspans}</text>
<rect x="28" y="28" width="${W - 56}" height="${H - 56}" fill="none" stroke="${INK}" stroke-width="8"/>
</svg>`;
}

/** Inline `data:` URI, ready for an `<img src>` or CSS background. */
export function posterDataUri(input: PosterInput): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(posterSvg(input))}`;
}
