import { readId } from "@/lib/data/normalize";
import type { RawRecord } from "@/lib/data/types";

/**
 * Validation for admin imports. Accepts the exact artefacts produced by
 * scrape.py — templates.json (array), details.json (id → record map), or a
 * combined { templates, details } document — and rejects anything it cannot
 * confidently normalise instead of silently dropping records.
 */

export interface ImportValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  templates: RawRecord[];
  details: Record<string, RawRecord>;
  capturedAt: string | null;
}

const MAX_RECORDS = 5000;

function isRecord(value: unknown): value is RawRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function validateImportPayload(input: unknown): ImportValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  let templates: RawRecord[] = [];
  let details: Record<string, RawRecord> = {};
  let capturedAt: string | null = null;

  if (Array.isArray(input)) {
    templates = input.filter(isRecord);
    if (templates.length !== input.length) {
      warnings.push(`${input.length - templates.length} non-object entries were skipped.`);
    }
  } else if (isRecord(input)) {
    if (Array.isArray(input.templates)) {
      templates = input.templates.filter(isRecord);
      if (typeof input.capturedAt === "string") capturedAt = input.capturedAt;
    }
    if (isRecord(input.details)) {
      for (const [key, value] of Object.entries(input.details)) {
        if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
        if (isRecord(value)) details[key] = value;
      }
    }
    if (templates.length === 0 && Object.keys(details).length === 0) {
      // Maybe a raw details.json map (id -> detail record).
      const entries = Object.entries(input).filter(
        ([key]) => key !== "__proto__" && key !== "constructor" && key !== "prototype",
      );
      const looksLikeDetails = entries.every(([, value]) => isRecord(value) && readId(value));
      if (looksLikeDetails && entries.length > 0) {
        details = Object.fromEntries(entries) as Record<string, RawRecord>;
        warnings.push("Input looked like a details.json map; treating it as detail records.");
      }
    }
  } else {
    errors.push("Payload must be a JSON object or array.");
  }

  if (templates.length === 0 && Object.keys(details).length === 0) {
    errors.push("No template records found. Expected templates.json, details.json or a combined document.");
  }

  const validTemplates: RawRecord[] = [];
  let missingIds = 0;
  for (const record of templates.slice(0, MAX_RECORDS)) {
    if (!readId(record.id)) {
      missingIds += 1;
      continue;
    }
    validTemplates.push(record);
  }
  if (missingIds > 0) {
    warnings.push(`${missingIds} records without an id were skipped.`);
  }
  if (templates.length > MAX_RECORDS) {
    errors.push(`Too many records (${templates.length}); the import limit is ${MAX_RECORDS}.`);
  }
  if (validTemplates.length === 0 && Object.keys(details).length === 0) {
    errors.push("Every record was missing an id.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    templates: validTemplates,
    details,
    capturedAt: capturedAt ?? new Date().toISOString(),
  };
}
