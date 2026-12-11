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

Captures are from the core dashboard PR. Final wording now describes negative
reported cost without asserting that the amount is a confirmed credit.

## Getting started

Use **Node.js 24.x** and **npm 11.x**. If you use nvm, run `nvm use` first.

```bash
git clone https://github.com/shashikiran6sk/service-pulse.git
cd service-pulse
```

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

## Architecture and stack

```mermaid
flowchart LR
  Browser[Browser / React] --> API[Next.js GET /api/usage]
  API --> Logic[Validation + analytics]
  Logic --> JSON[Local JSON dataset]
```

Next.js App Router and Route Handlers keep frontend and backend in one deployment,
with TypeScript contracts shared across the boundary. Zod validates runtime data
and queries; pure functions calculate metrics. React state handles filters and
fetch status. Tailwind styles the responsive layout, Recharts draws the two
trends, and Lucide supplies icons. Vitest tests business logic and HTTP handling.
Package versions are pinned in the npm lockfile.

The local file is appropriate for 241 immutable historical rows. A database,
authentication, external AI, separate Express server and infrastructure would add
setup without improving this assessment. Missing data and source identity
uncertainty are surfaced rather than hidden behind generic health labels.

## Data foundation

The unchanged source is included at `data/service-usage.json`. The server-only
`lib/dataset.ts` loader imports this file and calls the pure `validateDataset`
function. Static imports let Next.js bundle the file for server deployments.
The API uses the loader and validation layer; the dashboard fetches API results.

Validation preserves valid fields, reports unavailable values and explicitly
accounts for excluded source rows. See [data quality findings](docs/data-quality.md)
for the original checksum, schema, anomalies, identity assumptions and handling.
The actual source has 241 rows across 30 dates, four regions and nine literal
service identifiers. One exact duplicate is counted once. Two missing latencies
stay unavailable; the negative search cost is retained without claiming it is a
confirmed credit. Payments-API remains separate from payments-api, and the absent
web-gateway observation is not invented. Search's late-month deterioration is
retained as a plausible operational event.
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

## Verification and scope

The suite contains **73 tests** across validation, analytics, filters and HTTP
handling. It covers weighted rates with different traffic volumes, paired
eligibility, zero requests, missing latency, credits, exact/conflicting duplicates,
actual dataset regressions, empty selections, invalid queries and generic errors.
All CI steps passed on the dataset, API and core-dashboard PRs.

A fresh tracked-file copy of the merged application also passed the documented
`npm ci && npm run dev` command on port 3000, including homepage, CSS/JS assets,
default/search API totals and invalid-service handling. Lint, type checking,
all 73 tests and the production build passed in that clean copy with Node
24.18.0 and npm 11.16.0. No environment files or manual data download were used.

Production API verification independently recomputed the default and all nine
service selections from raw JSON, checking their summaries, service rows and all
300 daily buckets. Invalid queries returned 400 and unsupported POST returned 405.
Empty selections and internal-failure responses were tested using synthetic
loader fixtures; no real source service currently has an empty selection.

Native Chrome verification covered desktop layout, a responsive 390px viewport,
initial KPI/chart/table content, keyboard service selection, reset and data notes.
An offline request showed the error state; restoring connectivity and selecting
Try again recovered the expected metrics. The normal-use console initially had
zero messages; the intentional offline request produced an expected network
failure. Screenshots above are actual page captures. Forced loading/empty browser
states and automated end-to-end tests were not performed.

Optional date filtering, search, automatic insights, table sort controls and URL
synchronization were skipped to prioritize correctness and verification. Compact
quality notes are included in the core dashboard. No operational insight engine
is claimed: the search deterioration documented in the quality report is an
exploratory finding, not a generated dashboard alert.

One useful next improvement is a deterministic deterioration alert comparing the
latest seven complete days with the preceding seven, with explicit coverage and
baseline checks. It would surface search's observed deterioration immediately.

## Repository workflow and deployment

The public repository is already published. Feature work uses PRs, a required
GitHub Actions Verify check, up-to-date branches and squash merges. Main protection
also applies to admins and blocks force pushes and deletion; no independent
reviewer approval is mandated for this solo repository. Automatic merging is off.

To publish future work, create a feature branch from a clean, fast-forwarded main,
run the checks, commit the scoped change, push that branch and open a PR. Do not
push feature changes directly to main. Existing feature PRs are [data foundation
#1](https://github.com/shashikiran6sk/service-pulse/pull/1), [analytics/API
#2](https://github.com/shashikiran6sk/service-pulse/pull/2) and [dashboard
#3](https://github.com/shashikiran6sk/service-pulse/pull/3).

Deployment/CD is **not configured**. After approval, import this repository through
Vercel's GitHub integration, select the Next.js preset, root directory `.`, Node.js
24.x and production branch `main`. Use `npm ci` and `npm run build`; keep the default
Next.js output settings. No environment variables, database or paid integrations
are required. The Git integration can then provide PR previews and production
deployments from main. Verify the actual deployed homepage and `/api/usage` before
sharing a live URL. See [Next.js deployment documentation](https://vercel.com/docs/frameworks/full-stack/nextjs)
and [supported Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

## AI collaboration and review

The candidate supplied the scope, technology choices and workflow constraints.
Codex analyzed the original dataset, implemented the application and tests,
configured CI and repository protections, reviewed its diffs, independently
checked API arithmetic and used native Chrome for the manual checks above.
After the user authorized merging following successful CI, Codex performed the
squash merges. This does not claim independent human code review occurred.

Before submission, independently review `validateDataset`, `calculateMetrics`,
`buildUsageResponse`, query validation and the dashboard's request lifecycle.
Confirm the duplicate identity assumption, service-name policy and credit handling
are decisions you can explain. See the [engineering handover](docs/handover.md)
for file structure, interview questions and submission drafts.

## Tooling limitations

The dev and build scripts use Next.js's supported Webpack option. Turbopack's CSS
worker could not bind its local port in the assessment execution environment;
Webpack builds successfully without that worker requirement.

ESLint 9 is pinned for compatibility with the React and accessibility plugins
bundled in the Next.js ESLint configuration. npm reports that ESLint 9 is no longer
supported; upgrading to ESLint 10 requires those plugins to declare compatible
peer dependencies. No peer-dependency overrides are used.
