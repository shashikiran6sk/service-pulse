# ServicePulse

Service Operations Dashboard for exploring historical service usage, reliability
and reported cost.

This initial foundation contains a Next.js App Router application with React,
strict TypeScript, Tailwind CSS and ESLint. The dataset, API and dashboard features
will be introduced through subsequent pull requests.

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
npm run build      # Build for production
npm run start      # Serve the production build
```

Vitest tests and GitHub Actions CI are planned for the dataset foundation PR.
Deployment is not configured.

The dev and build scripts use Next.js's supported Webpack option. Turbopack's CSS
worker could not bind its local port in the assessment execution environment;
Webpack builds successfully without that worker requirement.

ESLint 9 is pinned for compatibility with the React and accessibility plugins
bundled in the Next.js ESLint configuration. npm reports that ESLint 9 is no longer
supported; upgrading to ESLint 10 requires those plugins to declare compatible
peer dependencies. No peer-dependency overrides are used.
