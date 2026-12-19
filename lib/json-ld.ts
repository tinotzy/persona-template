/**
 * JSON.stringify for <script type="application/ld+json"> blocks.
 * Escapes angle brackets and line separators so record titles coming from an
 * imported dataset can never break out of the script element.
 */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
