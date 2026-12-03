# TKA Platform

TKA Platform is a web application for managing learning content, practice activities, and computer-based assessments (CBT). It provides separate experiences for teachers/administrators and students.

## Technology

The reviewed source baseline is commit `7e932d1b1673906141fa492274a5a21c124d64bf`. At that baseline the package manifest declares Next.js 16.4.2, React 19.3.0, TypeScript, Supabase JS/SSR, Tiptap 3.32.2, KaTeX 0.18.3, Google APIs, and XLSX.

Treat `package.json` and the lockfile at the checked-out commit as authoritative; versions above describe the recorded baseline only.

## Local development

Requirements: a Node.js version compatible with the repository's Next.js version, npm, Git, and access to the required Supabase project for features that need backend data.

1. Clone the repository and check out the intended branch.
2. Install dependencies with `npm install`.
3. Create a local environment file using variable names required by the source. Never copy production secrets into an untrusted environment.
4. Start the development server with `npm run dev`.
5. Open `http://localhost:3000`.

## Available scripts

- `npm run dev` — local development server.
- `npm run build` — production build.
- `npm run start` — run the built application.
- `npm run lint` — ESLint.
- `npm run test:visual-math` — visual-math contract checks.
- `npm run test:visual-math:v2` — Fraction V2 checks.
- `npm run test:ai-question-contract` — AI question contract checks.

The reviewed manifest does not declare a generic `npm test` script. Do not report a test as run unless its command and result are recorded.

## Technical documentation

- [System overview](docs/architecture/system-overview.md)
- [Data lifecycle, pagination, and cache policy](docs/architecture/data-lifecycle.md)
- [Documentation maintenance](docs/operations/documentation-maintenance.md)

The linked feature/history records below retain their own historical context. They are useful references, not substitutes for current source and environment evidence:

- [Editor changes](docs/EDITOR-CHANGELOG.md)
- [Maze V2 changes](docs/MAZE-V2-CHANGELOG.md)
- [Security hardening review](docs/SECURITY-HARDENING-REVIEW.md)
- [AI visual math architecture](docs/ai-visual-math-architecture.md)
- [AI visual math engine](docs/ai-visual-math-engine.md)
- [Content pin feature plan](docs/RENCANA-FITUR-PIN-KONTEN.md)

## Important operational boundaries

The `main` branch is associated with Production deployment. A documentation-only commit may still trigger the configured Vercel pipeline; do not assume Markdown changes are deployment-free.

Never commit secrets, service-role keys, OAuth secrets, access tokens, or real student credentials. Use synthetic data in Test. Database migrations, RLS changes, Auth/Storage configuration, and Production operations require their own review and authorization.
