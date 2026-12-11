# ServicePulse

Service Operations Dashboard for exploring historical service usage, reliability
and reported cost.

This foundation contains a Next.js App Router application with React, strict
TypeScript, Tailwind CSS and ESLint, plus the original dataset and a tested Zod
validation layer. API and dashboard features will follow in separate pull requests.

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
The loader and validation layer are ready for the upcoming API; the placeholder
page does not display the dataset yet.

Validation preserves valid fields, reports unavailable values and explicitly
accounts for excluded source rows. See [data quality findings](docs/data-quality.md)
for the original checksum, schema, anomalies, identity assumptions and handling.
Tests cover real anomalies and synthetic invalid fields, duplicate conflicts,
coverage gaps, zero counts and negative costs. Analytics and filter tests will
arrive with those features.

The dev and build scripts use Next.js's supported Webpack option. Turbopack's CSS
worker could not bind its local port in the assessment execution environment;
Webpack builds successfully without that worker requirement.

ESLint 9 is pinned for compatibility with the React and accessibility plugins
bundled in the Next.js ESLint configuration. npm reports that ESLint 9 is no longer
supported; upgrading to ESLint 10 requires those plugins to declare compatible
peer dependencies. No peer-dependency overrides are used.
