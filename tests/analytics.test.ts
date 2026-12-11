import { describe, expect, it } from "vitest";
import source from "../data/service-usage.json";
import { buildUsageResponse, calculateMetrics } from "../lib/analytics";
import { validateDataset } from "../lib/validation";

function row(overrides: Record<string, unknown> = {}) {
  return {
    date: "2026-10-01", service: "auth-api", region: "ap-south-1",
    requests: 1000, errors: 10, p95_ms: 100, cost_usd: 5,
    ...overrides,
  };
}

describe("metric definitions", () => {
  it("weights error rates by corresponding traffic rather than averaging percentages", () => {
    const records = validateDataset([row(), row({ service: "search", requests: 10, errors: 5 })]).records;
    const result = calculateMetrics(records);
    expect(result.totalRequests).toBe(1010);
    expect(result.errorRate).toBeCloseTo((15 / 1010) * 100, 10);
    expect(result.errorRateBasis).toEqual({ requests: 1010, errors: 15 });
    expect(result.errorRate).not.toBe(25.5);
  });

  it("uses exactly the same eligible rows in both error-rate sums", () => {
    const records = validateDataset([
      row(), row({ service: "missing-errors", requests: 9000, errors: null }),
      row({ service: "missing-requests", requests: null, errors: 500 }),
    ]).records;
    const result = calculateMetrics(records);
    expect(result.totalRequests).toBe(10000);
    expect(result.totalErrors).toBe(510);
    expect(result.errorRateBasis).toEqual({ requests: 1000, errors: 10 });
    expect(result.errorRate).toBe(1);
    expect(result.eligibleRecords.reliability).toBe(1);
  });

  it("returns an unavailable rate for zero volume, while retaining valid zeros", () => {
    const result = calculateMetrics(validateDataset([row({ requests: 0, errors: 0, cost_usd: 0 })]).records);
    expect(result.totalRequests).toBe(0);
    expect(result.totalErrors).toBe(0);
    expect(result.netReportedCost).toBe(0);
    expect(result.errorRate).toBeNull();
    expect(result.errorRateBasis).toEqual({ requests: 0, errors: 0 });
  });

  it("distinguishes a measured zero error rate from an unavailable rate", () => {
    expect(calculateMetrics(validateDataset([row({ errors: 0 })]).records).errorRate).toBe(0);
  });

  it("does not turn missing latency into zero or an overall percentile", () => {
    const result = calculateMetrics(validateDataset([row({ p95_ms: null }), row({ service: "search", p95_ms: 300 })]).records);
    expect(result.maxReportedP95).toBe(300);
    expect(result.eligibleRecords.latency).toBe(1);
    expect(calculateMetrics(validateDataset([row({ p95_ms: null })]).records).maxReportedP95).toBeNull();
  });

  it("includes credits and rounds the aggregate cost to cents", () => {
    const records = validateDataset([row({ cost_usd: 0.1 }), row({ service: "search", cost_usd: 0.2 }), row({ service: "credit", cost_usd: -0.15 })]).records;
    expect(calculateMetrics(records).netReportedCost).toBe(0.15);
  });

  it("returns null for absent fields and empty selections", () => {
    expect(calculateMetrics([])).toMatchObject({ observations: 0, totalRequests: null, totalErrors: null, errorRate: null, netReportedCost: null, maxReportedP95: null });
    const result = calculateMetrics(validateDataset([row({ requests: null, errors: null, cost_usd: null })]).records);
    expect(result.totalRequests).toBeNull();
    expect(result.totalErrors).toBeNull();
    expect(result.netReportedCost).toBeNull();
    expect(result.calculationWarnings).toHaveLength(0);
  });

  it("does not return unsafe count sums or nonfinite cost totals", () => {
    const records = validateDataset([row({ requests: Number.MAX_SAFE_INTEGER, cost_usd: 1e308 }), row({ service: "search", requests: Number.MAX_SAFE_INTEGER, cost_usd: 1e308 })]).records;
    const result = calculateMetrics(records);
    expect(result.totalRequests).toBeNull();
    expect(result.errorRate).toBeNull();
    expect(result.netReportedCost).toBeNull();
    expect(result.calculationWarnings).toHaveLength(2);
  });
});

describe("response aggregation and filters", () => {
  it("filters summary, series, services and relevant warnings consistently", () => {
    const dataset = validateDataset([row({ cost_usd: -5 }), row({ service: "search", requests: 10, errors: 5 })]);
    const result = buildUsageResponse(dataset, { service: "search" });
    expect(result.summary.totalRequests).toBe(10);
    expect(result.timeSeries[0].totalRequests).toBe(10);
    expect(result.services.map((service) => service.service)).toEqual(["search"]);
    expect(result.dataQuality.datasetIssues).toHaveLength(1);
    expect(result.dataQuality.selectionIssues).toEqual([]);
    expect(result.metadata.services).toEqual(["auth-api", "search"]);
  });

  it("orders days chronologically and keeps absent days explicitly unavailable", () => {
    const dataset = validateDataset([row({ date: "2026-10-03" }), row()]);
    const result = buildUsageResponse(dataset, { service: null });
    expect(result.timeSeries.map((day) => day.date)).toEqual(["2026-10-01", "2026-10-02", "2026-10-03"]);
    expect(result.timeSeries[1]).toMatchObject({ observations: 0, totalRequests: null, errorRate: null });
    expect(dataset.records).toHaveLength(2);
    expect(result.summary.observations).toBe(2);
  });

  it("sorts service summaries by weighted error rate with unavailable values last", () => {
    const dataset = validateDataset([row(), row({ service: "search", errors: 30 }), row({ service: "no-traffic", requests: 0, errors: 0 })]);
    expect(buildUsageResponse(dataset, { service: null }).services.map((service) => service.service)).toEqual(["search", "auth-api", "no-traffic"]);
  });

  it("supports empty selections without fabricated daily observations", () => {
    const result = buildUsageResponse(validateDataset([row()]), { service: "no-match" });
    expect(result.summary.totalRequests).toBeNull();
    expect(result.timeSeries).toEqual([]);
    expect(result.services).toEqual([]);
  });
});

describe("source-data reference calculations", () => {
  const dataset = validateDataset(source);
  const result = buildUsageResponse(dataset, { service: null });

  it("matches the independent Python totals after exact deduplication", () => {
    expect(result.summary).toMatchObject({ observations: 240, totalRequests: 44817354, totalErrors: 168255, netReportedCost: 16730, maxReportedP95: 1389 });
    expect(result.summary.errorRate).toBeCloseTo(0.3754237699976665, 12);
    expect(result.summary.eligibleRecords.latency).toBe(238);
    expect(result.timeSeries).toHaveLength(30);
    expect(result.services).toHaveLength(9);
  });

  it("preserves the ambiguous identifier and the gateway coverage gap", () => {
    const variant = buildUsageResponse(dataset, { service: "Payments-API" });
    expect(variant.summary.totalRequests).toBe(588035);
    expect(variant.summary.observations).toBe(1);
    expect(variant.timeSeries.filter((day) => day.observations === 0)).toHaveLength(29);
    const gateway = buildUsageResponse(dataset, { service: "web-gateway" });
    expect(gateway.summary.totalRequests).toBe(15859181);
    expect(gateway.timeSeries.find((day) => day.date === "2026-10-19")?.totalRequests).toBeNull();
  });

  it("matches independent search totals including its negative reported cost", () => {
    const search = buildUsageResponse(dataset, { service: "search" });
    expect(search.summary).toMatchObject({ totalRequests: 6930654, totalErrors: 79002, netReportedCost: 3183.93, maxReportedP95: 1389 });
    expect(search.summary.errorRate).toBeCloseTo(1.1398924257364456, 12);
    expect(search.dataQuality.selectionIssues.some((issue) => issue.code === "negative-cost")).toBe(true);
  });
});
