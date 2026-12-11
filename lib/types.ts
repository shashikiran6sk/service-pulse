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
