# ServicePulse

Service Operations Dashboard for exploring historical service usage, reliability
and reported cost.

ServicePulse combines a service-filtered operations dashboard with a small Next.js
API, strict TypeScript, Tailwind CSS and a tested Zod validation layer.

The dashboard includes three KPIs, daily request and error-rate charts, a service
performance table, service drill-down, reset, data notes and loading/error/empty
states. It consumes the API; UI components do not calculate business metrics.
In-flight requests are aborted when filters change, and results for an old
selection are hidden while the current selection loads.

![ServicePulse desktop dashboard](docs/screenshots/desktop.png)

[Actual 390px mobile capture](docs/screenshots/mobile.png)

## Getting started

Use **Node.js 24.x** and **npm 11.x**. If you use nvm, run `nvm use` first.

From the repository directory, start the application with:

```bash
npm ci && npm run dev
```

Open <http://localhost:3000>. No environment variables or external services are
required.

## Available commands

```bash
npm run dev        # Start the development server
npm run lint       # Check ESLint rules; warnings fail the check
npm run typecheck  # Generate Next.js types and check TypeScript
npm test           # Run Vitest validation and source-data regression tests
npm run build      # Build for production
npm run start      # Serve the production build
```

GitHub Actions runs installation, lint, type checking, Vitest tests and a production
build on pull requests targeting `main` and pushes to `main`. Deployment is not
configured.

## Data foundation

The unchanged source is included at `data/service-usage.json`. The server-only
`lib/dataset.ts` loader imports this file and calls the pure `validateDataset`
function. Static imports let Next.js bundle the file for server deployments.
The API uses the loader and validation layer; the dashboard fetches API results.

Validation preserves valid fields, reports unavailable values and explicitly
accounts for excluded source rows. See [data quality findings](docs/data-quality.md)
for the original checksum, schema, anomalies, identity assumptions and handling.
Tests cover real anomalies and synthetic invalid fields, duplicate conflicts,
coverage gaps, zero counts and negative costs. Analytics, service-filter and HTTP
handler tests cover weighted rates, empty selections and graceful errors.

## API

`GET /api/usage` serves the historical dataset through a Next.js Route Handler.
No separate backend server or database is needed, including on Vercel.

```bash
curl 'http://localhost:3000/api/usage'
curl 'http://localhost:3000/api/usage?service=search'
curl 'http://localhost:3000/api/usage?service=Payments-API'
```

The optional `service` parameter matches an exact identifier from
`metadata.services`, including case. Omit it for all services. Empty values,
repeated parameters, unknown identifiers and unsupported parameters return HTTP
400 with `{ "error": { "code": "INVALID_QUERY", "message": "..." } }`.
Date ranges and search are not implemented yet; these parameters are rejected
rather than silently ignored.

Successful responses contain `metadata`, `filters`, `summary`, `timeSeries`,
`services` and `dataQuality`; see `UsageResponse` in `lib/types.ts`. Dataset metadata
always describes the full source so the service dropdown and coverage remain
stable. Other sections reflect the service selection. Service summaries default
to descending weighted error rate, with unavailable rates last.

Data quality includes separate `datasetIssues` and relevant `selectionIssues`.
Grouped identifier-ambiguity warnings retain related source rows from both
identifiers for context; their row lists are not counts of selected observations.
Invalid-identity warnings that cannot be assigned to a service remain dataset-wide.

A valid selection without usable observations returns HTTP 200 with empty service
and time-series arrays and unavailable summary values. This is unit-tested with a
conflicting-identity fixture; every identifier in the supplied dataset currently
has at least one usable observation. Unexpected load or calculation failures return
a generic, retryable HTTP 500 (`DATA_UNAVAILABLE`), without internal error details.
Responses use `Cache-Control: no-store`.

## Metric definitions

- **Total requests:** sum valid request counts. `totalErrors` independently sums
  valid error counts. Each has an eligible-record count.
- **Overall error rate (%):** sum errors / sum requests × 100, using only rows
  with both valid fields. This is a weighted rate, never a mean of percentages.
  `errorRateBasis` exposes its actual sums; `eligibleRecords.reliability` exposes
  the number of paired observations. It can differ from the standalone totals
  when a count field is missing. A zero denominator produces `null`, not 0%.
- **Net reported cost (USD):** sum eligible costs, including negative reported
  values. Round the aggregate to cents; preserve source values unchanged.
- **Maximum reported p95 (ms):** maximum eligible observation-level `p95_ms`.
  It is neither an overall percentile nor an average of percentiles. The source
  does not contain individual request latencies. Missing latency is never zero.

Unavailable fields and empty selections produce `null`. Valid measured zeros
remain zero. Unsupported numeric overflow or unsafe aggregate count precision
also produces `null`, accompanied by `calculationWarnings`; the supplied dataset
does not trigger these warnings.

Daily series cover the available calendar range chronologically. A missing day
has `observations: 0` and unavailable metrics. These are explicit chart buckets,
not fabricated source observations; a chart must leave their lines disconnected.

The dev and build scripts use Next.js's supported Webpack option. Turbopack's CSS
worker could not bind its local port in the assessment execution environment;
Webpack builds successfully without that worker requirement.

ESLint 9 is pinned for compatibility with the React and accessibility plugins
bundled in the Next.js ESLint configuration. npm reports that ESLint 9 is no longer
supported; upgrading to ESLint 10 requires those plugins to declare compatible
peer dependencies. No peer-dependency overrides are used.
