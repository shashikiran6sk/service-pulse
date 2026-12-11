import type {
  AppliedFilters, NumericField, UsageMetrics, UsageRecord, UsageResponse, ValidatedDataset,
} from "./types";

function sum(records: UsageRecord[], field: NumericField): number | null {
  const values = records.map((record) => record[field]).filter((value) => value !== null);
  if (!values.length) return null;
  const total = values.reduce((value, next) => value + next, 0);
  if (!Number.isFinite(total)) return null;
  if ((field === "requests" || field === "errors") && !Number.isSafeInteger(total)) return null;
  // Report USD totals to cents after aggregation; never change source field values.
  if (field === "cost_usd") {
    const rounded = Math.round(total * 100) / 100;
    return Number.isFinite(rounded) ? rounded : null;
  }
  return total;
}

export function calculateMetrics(records: UsageRecord[]): UsageMetrics {
  const reliability = records.filter((record) => record.requests !== null && record.errors !== null);
  const requests = sum(reliability, "requests");
  const errors = sum(reliability, "errors");
  const latencies = records.map((record) => record.p95_ms).filter((value) => value !== null);
  const totalRequests = sum(records, "requests");
  const totalErrors = sum(records, "errors");
  const netReportedCost = sum(records, "cost_usd");
  const calculationWarnings: string[] = [];
  if ((totalRequests === null && records.some((record) => record.requests !== null)) ||
      (totalErrors === null && records.some((record) => record.errors !== null))) {
    calculationWarnings.push("Count sums exceed safe numeric precision; affected totals and rates are unavailable.");
  }
  if (netReportedCost === null && records.some((record) => record.cost_usd !== null)) {
    calculationWarnings.push("Cost sum exceeds the supported numeric range and is unavailable.");
  }

  return {
    observations: records.length,
    calculationWarnings,
    totalRequests,
    totalErrors,
    errorRate: requests !== null && requests > 0 && errors !== null ? (errors / requests) * 100 : null,
    netReportedCost,
    maxReportedP95: latencies.length ? Math.max(...latencies) : null,
    eligibleRecords: {
      requests: records.filter((record) => record.requests !== null).length,
      errors: records.filter((record) => record.errors !== null).length,
      reliability: reliability.length,
      cost: records.filter((record) => record.cost_usd !== null).length,
      latency: latencies.length,
    },
    errorRateBasis: { requests, errors },
  };
}

export function buildUsageResponse(dataset: ValidatedDataset, filters: AppliedFilters): UsageResponse {
  const records = dataset.records.filter((record) => filters.service === null || record.service === filters.service);
  const services = [...new Set(records.map((record) => record.service))].map((service) => {
    const observations = records.filter((record) => record.service === service);
    return {
      service,
      regions: [...new Set(observations.map((record) => record.region))].sort(),
      ...calculateMetrics(observations),
    };
  }).sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1) || a.service.localeCompare(b.service));

  const timeSeries: UsageResponse["timeSeries"] = [];
  if (records.length && dataset.metadata.from && dataset.metadata.to) {
    const day = new Date(`${dataset.metadata.from}T00:00:00Z`);
    while (day.toISOString().slice(0, 10) <= dataset.metadata.to) {
      const date = day.toISOString().slice(0, 10);
      // Empty buckets explicitly describe absence; they are not source observations.
      timeSeries.push({ date, ...calculateMetrics(records.filter((record) => record.date === date)) });
      day.setUTCDate(day.getUTCDate() + 1);
    }
  }

  return {
    metadata: dataset.metadata,
    filters,
    summary: calculateMetrics(records),
    timeSeries,
    services,
    dataQuality: {
      datasetIssues: dataset.issues,
      selectionIssues: dataset.issues.filter((issue) => filters.service === null || issue.services.includes(filters.service)),
    },
  };
}
