import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type {
  DataQualityIssue,
  NumericField,
  UsageRecord,
  ValidatedDataset,
} from "./types";

const identifier = z.string().min(1).refine((value) => value === value.trim());
const identitySchema = z.object({
  date: z.iso.date(),
  service: identifier,
  region: identifier,
});
const countSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const numericSchemas: Record<NumericField, z.ZodType<number>> = {
  requests: countSchema,
  errors: countSchema,
  p95_ms: z.number().finite().nonnegative(),
  cost_usd: z.number().finite(),
};
const numericFields: NumericField[] = ["requests", "errors", "p95_ms", "cost_usd"];

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function context(records: UsageRecord[]) {
  return {
    sourceRows: records.map((record) => record.sourceRow),
    services: unique(records.map((record) => record.service)),
    dates: unique(records.map((record) => record.date)),
  };
}

function validateNumber(
  field: NumericField,
  value: unknown,
  record: UsageRecord,
  issues: DataQualityIssue[],
): number | null {
  const result = numericSchemas[field].safeParse(value);
  if (result.success) return result.data;

  issues.push({
    code: value === null || value === undefined ? "missing-value" : "invalid-value",
    ...context([record]),
    field,
    message: `${field} is missing or invalid.`,
    handling: "This field is unavailable; other valid fields remain eligible.",
  });
  return null;
}

/** Pure validation: never mutates the input or repairs an ambiguous identity. */
export function validateDataset(input: unknown): ValidatedDataset {
  if (!Array.isArray(input)) {
    throw new Error("Usage dataset must be a JSON array.");
  }

  const issues: DataQualityIssue[] = [];
  const excludedSourceRows: number[] = [];
  const candidates: { record: UsageRecord; raw: Record<string, unknown> }[] = [];

  input.forEach((raw: unknown, index) => {
    const sourceRow = index + 1;
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      excludedSourceRows.push(sourceRow);
      issues.push({
        code: "invalid-record",
        sourceRows: [sourceRow], services: [], dates: [],
        message: "Source row is not an object.",
        handling: "Excluded from calculations; the unchanged source retains it.",
      });
      return;
    }

    const row = raw as Record<string, unknown>;
    const identity = identitySchema.safeParse(row);
    if (!identity.success) {
      excludedSourceRows.push(sourceRow);
      issues.push({
        code: "invalid-identity",
        sourceRows: [sourceRow],
        services: identifier.safeParse(row.service).success ? [row.service as string] : [],
        dates: z.iso.date().safeParse(row.date).success ? [row.date as string] : [],
        message: "Date, service or region is missing or invalid.",
        handling: "Excluded because it cannot be reliably assigned to a daily service/region identity. Raw data is preserved.",
      });
      return;
    }

    const record: UsageRecord = {
      sourceRow, ...identity.data,
      requests: null, errors: null, p95_ms: null, cost_usd: null,
    };
    for (const field of numericFields) {
      record[field] = validateNumber(field, row[field], record, issues);
    }
    if (record.requests !== null && record.errors !== null && record.errors > record.requests) {
      issues.push({
        code: "errors-exceed-requests", ...context([record]), field: "errors",
        message: "Reported errors exceed reported requests.",
        handling: "Errors are unavailable; requests, latency and cost remain eligible.",
      });
      record.errors = null;
    }
    if (record.requests === 0) {
      issues.push({
        code: "zero-requests", ...context([record]), field: "requests",
        message: "No requests were reported for this observation.",
        handling: "Retained as zero volume; an error rate needs a positive eligible request denominator.",
      });
    }
    if (record.cost_usd !== null && record.cost_usd < 0) {
      issues.push({
        code: "negative-cost", ...context([record]), field: "cost_usd",
        message: "Negative reported cost may represent a credit; its meaning is unverified.",
        handling: "Retained in net reported cost without changing its sign.",
      });
    }
    candidates.push({ record, raw: row });
  });

  // Daily service/region aggregates define identity; region is never dropped.
  const groups = new Map<string, typeof candidates>();
  for (const candidate of candidates) {
    const { date, service, region } = candidate.record;
    const key = JSON.stringify([date, service, region]);
    const group = groups.get(key) ?? [];
    group.push(candidate);
    groups.set(key, group);
  }

  const records: UsageRecord[] = [];
  for (const group of groups.values()) {
    const first = group[0];
    if (group.length === 1) {
      records.push(first.record);
      continue;
    }
    // Compare full raw objects, including extra fields and regardless of key order.
    const exact = group.every((item) => isDeepStrictEqual(item.raw, first.raw));
    const excluded = exact ? group.slice(1) : group;
    excludedSourceRows.push(...excluded.map((item) => item.record.sourceRow));
    issues.push({
      code: exact ? "exact-duplicate" : "conflicting-duplicate",
      ...context(group.map((item) => item.record)),
      message: exact ? "Identical daily observations repeat." : "Daily observations have conflicting values for the same identity.",
      handling: exact
        ? "Count the first identical observation once; exclude subsequent copies. Preserve all raw rows."
        : "Exclude the entire conflicting identity from calculations until resolved; do not choose a winner. Preserve all raw rows.",
    });
    if (exact) records.push(first.record);
  }

  const observed = candidates.map((candidate) => candidate.record);
  const services = unique(observed.map((record) => record.service));
  const dates = unique(observed.map((record) => record.date));
  const from = dates[0] ?? null;
  const to = dates.at(-1) ?? null;

  const nameGroups = new Map<string, UsageRecord[]>();
  for (const record of observed) {
    const key = record.service.toLowerCase();
    const group = nameGroups.get(key) ?? [];
    group.push(record);
    nameGroups.set(key, group);
  }
  for (const group of nameGroups.values()) {
    if (new Set(group.map((record) => record.service)).size > 1) {
      issues.push({
        code: "service-name-variant", ...context(group),
        message: "Service identifiers differ only by letter case; their relationship is unverified.",
        handling: "Keep identifiers separate. Do not lowercase or reassign observations without authoritative mapping.",
      });
    }
  }

  if (from && to) {
    const calendar: string[] = [];
    const day = new Date(`${from}T00:00:00Z`);
    while (day.toISOString().slice(0, 10) <= to) {
      calendar.push(day.toISOString().slice(0, 10));
      day.setUTCDate(day.getUTCDate() + 1);
    }
    for (const service of services) {
      const available = new Set(records.filter((record) => record.service === service).map((record) => record.date));
      const missing = calendar.filter((date) => !available.has(date));
      if (missing.length) {
        issues.push({
          code: "coverage-gap", sourceRows: [], services: [service], dates: missing,
          message: "No usable daily observation for this identifier on the listed dates.",
          handling: "Report a coverage gap, not zero usage. Do not fabricate records. Daily coverage is a reference expectation, not a verified service schedule.",
        });
      }
    }
  }

  return {
    records,
    issues,
    metadata: {
      rawRecordCount: input.length,
      usableRecordCount: records.length,
      excludedSourceRows: excludedSourceRows.sort((a, b) => a - b),
      services,
      regions: unique(observed.map((record) => record.region)),
      dates, from, to,
    },
  };
}
