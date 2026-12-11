import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import source from "../data/service-usage.json";
import { validateDataset } from "../lib/validation";

function row(overrides: Record<string, unknown> = {}) {
  return {
    date: "2026-10-01", service: "auth-api", region: "ap-south-1",
    requests: 100, errors: 2, p95_ms: 120, cost_usd: 3.25,
    ...overrides,
  };
}

describe("field-level validation", () => {
  it("keeps traffic and cost when latency is missing", () => {
    const result = validateDataset([row({ p95_ms: null })]);
    expect(result.records[0]).toMatchObject({ requests: 100, errors: 2, cost_usd: 3.25, p95_ms: null });
    expect(result.issues).toContainEqual(expect.objectContaining({ code: "missing-value", field: "p95_ms", sourceRows: [1] }));
  });

  it("does not turn absent cost into zero", () => {
    const input: Record<string, unknown> = row();
    delete input.cost_usd;
    expect(validateDataset([input]).records[0].cost_usd).toBeNull();
  });

  it.each([
    ["requests", -1], ["requests", 1.5], ["requests", "100"],
    ["requests", Number.MAX_SAFE_INTEGER + 1],
    ["errors", -1], ["errors", "2"], ["errors", 0.5],
    ["p95_ms", -20], ["p95_ms", "120"], ["p95_ms", Infinity],
    ["cost_usd", NaN], ["cost_usd", "3.25"],
  ])("makes invalid %s=%s unavailable without coercion", (field, value) => {
    const result = validateDataset([row({ [field]: value })]);
    expect(result.records[0]).toHaveProperty(field as string, null);
    expect(result.issues).toContainEqual(expect.objectContaining({ code: "invalid-value", field }));
  });

  it("rejects impossible error counts without discarding valid requests", () => {
    const result = validateDataset([row({ requests: 10, errors: 11 })]);
    expect(result.records[0]).toMatchObject({ requests: 10, errors: null, p95_ms: 120, cost_usd: 3.25 });
    expect(result.issues[0].code).toBe("errors-exceed-requests");
  });

  it("retains zero request counts and explicitly warns about the denominator", () => {
    const result = validateDataset([row({ requests: 0, errors: 0 })]);
    expect(result.records[0]).toMatchObject({ requests: 0, errors: 0 });
    expect(result.issues[0].code).toBe("zero-requests");
  });

  it("retains negative costs as unverified possible credits", () => {
    const result = validateDataset([row({ cost_usd: -10 })]);
    expect(result.records[0].cost_usd).toBe(-10);
    expect(result.issues[0].code).toBe("negative-cost");
  });

  it("does not discard a valid error count when requests are unavailable", () => {
    const result = validateDataset([row({ requests: null })]);
    expect(result.records[0]).toMatchObject({ requests: null, errors: 2 });
  });

  it("never modifies its source records", () => {
    const input = [row({ p95_ms: null }), row({ cost_usd: -2 })];
    const before = structuredClone(input);
    validateDataset(input);
    expect(input).toEqual(before);
  });
});

describe("identity and record accounting", () => {
  it.each(["2026-02-30", "2026-13-01", "2026-1-01", "2026-10-01T00:00:00Z"])("quarantines invalid date %s", (date) => {
    const result = validateDataset([row({ date }), row()]);
    expect(result.metadata.excludedSourceRows).toEqual([1]);
    expect(result.records).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({ code: "invalid-identity", sourceRows: [1] });
  });

  it.each([{ service: "" }, { region: null }, { service: " auth-api " }])("does not repair an invalid identity: %s", (overrides) => {
    const result = validateDataset([row(overrides)]);
    expect(result.records).toEqual([]);
    expect(result.metadata.excludedSourceRows).toEqual([1]);
  });

  it("accounts for malformed rows instead of silently dropping them", () => {
    const result = validateDataset([null, "bad", [], row()]);
    expect(result.metadata.rawRecordCount).toBe(4);
    expect(result.metadata.excludedSourceRows).toEqual([1, 2, 3]);
    expect(result.records[0].sourceRow).toBe(4);
    expect(result.issues.filter((issue) => issue.code === "invalid-record")).toHaveLength(3);
  });

  it("rejects an unusable dataset root clearly", () => {
    expect(() => validateDataset({ records: [] })).toThrow("must be a JSON array");
  });

  it("handles an empty dataset without invented dates or services", () => {
    const result = validateDataset([]);
    expect(result.records).toEqual([]);
    expect(result.issues).toEqual([]);
    expect(result.metadata).toMatchObject({ from: null, to: null, services: [], rawRecordCount: 0 });
  });
});

describe("duplicate and coverage policy", () => {
  it("counts exact duplicates once, including objects with different key order", () => {
    const original = row();
    const reversed = Object.fromEntries(Object.entries(original).reverse());
    const result = validateDataset([original, reversed]);
    expect(result.records).toHaveLength(1);
    expect(result.metadata.excludedSourceRows).toEqual([2]);
    expect(result.issues[0]).toMatchObject({ code: "exact-duplicate", sourceRows: [1, 2] });
  });

  it("quarantines a whole conflicting identity instead of picking first or last", () => {
    const result = validateDataset([row(), row({ errors: 9 }), row({ service: "search" })]);
    expect(result.records.map((record) => record.service)).toEqual(["search"]);
    expect(result.metadata.excludedSourceRows).toEqual([1, 2]);
    expect(result.issues).toContainEqual(expect.objectContaining({ code: "conflicting-duplicate", sourceRows: [1, 2] }));
  });

  it("compares the raw values even when validation would produce identical nulls", () => {
    const result = validateDataset([row({ p95_ms: null }), row({ p95_ms: -1 })]);
    expect(result.records).toEqual([]);
    expect(result.issues.some((issue) => issue.code === "conflicting-duplicate")).toBe(true);
  });

  it("does not deduplicate across regions", () => {
    const result = validateDataset([row(), row({ region: "eu-west-1" })]);
    expect(result.records).toHaveLength(2);
    expect(result.metadata.excludedSourceRows).toEqual([]);
  });

  it("preserves case variants rather than merging or reassigning them", () => {
    const result = validateDataset([row({ service: "payments-api" }), row({ service: "Payments-API" })]);
    expect(result.metadata.services).toEqual(["Payments-API", "payments-api"]);
    expect(result.records).toHaveLength(2);
    expect(result.issues[0].code).toBe("service-name-variant");
  });

  it("reports absent days without fabricating observations", () => {
    const result = validateDataset([row(), row({ date: "2026-10-03" })]);
    expect(result.records).toHaveLength(2);
    expect(result.issues).toContainEqual(expect.objectContaining({ code: "coverage-gap", dates: ["2026-10-02"], services: ["auth-api"], sourceRows: [] }));
  });
});

describe("original dataset regressions", () => {
  const result = validateDataset(source);

  it("preserves the downloaded source bytes", () => {
    const bytes = readFileSync(new URL("../data/service-usage.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("b819e48538d09905f4a7a8b7c9cafab2da390ae0dc642480c698ec87220412c3");
  });

  it("accounts for the duplicate and all observed identifiers", () => {
    expect(result.metadata).toMatchObject({ rawRecordCount: 241, usableRecordCount: 240, excludedSourceRows: [91], from: "2026-10-01", to: "2026-10-30" });
    expect(result.metadata.services).toHaveLength(9);
    expect(result.metadata.regions).toHaveLength(4);
    expect(result.metadata.dates).toHaveLength(30);
    expect(result.issues.find((issue) => issue.code === "exact-duplicate")?.sourceRows).toEqual([90, 91]);
  });

  it("reports both null latency values and retains the possible credit", () => {
    expect(result.issues.filter((issue) => issue.code === "missing-value").map((issue) => issue.sourceRows)).toEqual([[38], [114]]);
    expect(result.records.find((record) => record.sourceRow === 67)?.cost_usd).toBe(-130.28);
    expect(result.issues.filter((issue) => issue.code === "negative-cost")).toHaveLength(1);
  });

  it("exposes the October 19 identity ambiguity and coverage gaps", () => {
    expect(result.records.find((record) => record.sourceRow === 152)?.service).toBe("Payments-API");
    const gaps = result.issues.filter((issue) => issue.code === "coverage-gap");
    expect(gaps).toHaveLength(2);
    expect(gaps.find((issue) => issue.services[0] === "web-gateway")?.dates).toEqual(["2026-10-19"]);
    expect(gaps.find((issue) => issue.services[0] === "Payments-API")?.dates).toHaveLength(29);
  });

  it("retains the search deterioration instead of treating it as corrupt data", () => {
    const observation = result.records.find((record) => record.service === "search" && record.date === "2026-10-30");
    expect(observation).toMatchObject({ errors: 9911, p95_ms: 1389 });
    expect(result.issues.some((issue) => issue.code === "invalid-value")).toBe(false);
  });
});
