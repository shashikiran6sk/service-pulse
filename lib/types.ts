export interface UsageRecord {
  /** One-based position in the unchanged source JSON array. */
  sourceRow: number;
  date: string;
  service: string;
  region: string;
  requests: number | null;
  errors: number | null;
  p95_ms: number | null;
  cost_usd: number | null;
}

export type NumericField = "requests" | "errors" | "p95_ms" | "cost_usd";

export type DataQualityCode =
  | "invalid-record"
  | "invalid-identity"
  | "missing-value"
  | "invalid-value"
  | "errors-exceed-requests"
  | "zero-requests"
  | "negative-cost"
  | "exact-duplicate"
  | "conflicting-duplicate"
  | "service-name-variant"
  | "coverage-gap";

export interface DataQualityIssue {
  code: DataQualityCode;
  sourceRows: number[];
  services: string[];
  dates: string[];
  field?: NumericField;
  message: string;
  handling: string;
}

export interface DatasetMetadata {
  rawRecordCount: number;
  usableRecordCount: number;
  excludedSourceRows: number[];
  services: string[];
  regions: string[];
  dates: string[];
  from: string | null;
  to: string | null;
}

export interface ValidatedDataset {
  records: UsageRecord[];
  issues: DataQualityIssue[];
  metadata: DatasetMetadata;
}

export interface UsageMetrics {
  observations: number;
  calculationWarnings: string[];
  totalRequests: number | null;
  totalErrors: number | null;
  errorRate: number | null;
  netReportedCost: number | null;
  maxReportedP95: number | null;
  eligibleRecords: {
    requests: number;
    errors: number;
    reliability: number;
    cost: number;
    latency: number;
  };
  errorRateBasis: { requests: number | null; errors: number | null };
}

export interface AppliedFilters {
  service: string | null;
}

export interface DailyMetrics extends UsageMetrics {
  date: string;
}

export interface ServiceSummary extends UsageMetrics {
  service: string;
  regions: string[];
}

export interface UsageResponse {
  metadata: DatasetMetadata;
  filters: AppliedFilters;
  summary: UsageMetrics;
  timeSeries: DailyMetrics[];
  services: ServiceSummary[];
  dataQuality: {
    datasetIssues: DataQualityIssue[];
    selectionIssues: DataQualityIssue[];
  };
}
