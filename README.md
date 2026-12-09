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



## Test environment synchronization archive — 2026-12-10

The current Production → Test database synchronization and recovery work is tracked in the separate private repository **[tka-platform-migration](https://github.com/hasanaskari88/tka-platform-migration)**. That repository is the working authority for Test-side findings, runbooks, and execution status; this application repository remains the historical source/application record.

Latest cross-repository status:
- A read-only comparison confirms matching catalog structures for Production/Test `auth.users` (35 columns) and `auth.identities` (9 columns).
- Eight application foreign keys to `auth.users` match across environments. Production's Auth user-created trigger is not to be copied into Test.
- The safe sync design requires Auth stable-record replacement, dynamic application restore, dependent external-policy recreation, and final checks in one Test-side transaction. This avoids a separately committed Auth refresh leaving application rows inconsistent after a later restore failure.
- UUIDs and password hashes are to be retained; generated columns are omitted. Auth schema DDL and transient sessions/tokens/MFA state are not part of this transfer.
- **Implementation is pending.** The integrated transaction, workflow wiring, and shell/static checks are not yet complete. No Test database write, Production write, or website deployment has been performed as part of this investigation.

For the authoritative procedure and evidence, see the [dynamic Production → Test sync runbook](https://github.com/hasanaskari88/tka-platform-migration/blob/main/docs/procedures/dynamic-production-to-test-sync.md), [working register](https://github.com/hasanaskari88/tka-platform-migration/blob/main/README.md), and [change history](https://github.com/hasanaskari88/tka-platform-migration/blob/main/docs/change-history/CHANGELOG.md). This archive entry records the cross-repository status only; it does not modify application behavior.


## Archive authority correction — 2026-12-10 (latest)

> **STATUS TERBARU: BLOCKED / JANGAN JALANKAN SYNC.** Catatan lama yang menyebut engine sync tersedia atau memberi langkah dispatch adalah historis dan tidak berlaku. Workflow yang saat ini tersimpan masih berupa implementasi lama app-only; rancangan Auth + aplikasi dalam satu transaksi belum diintegrasikan dan diuji secara statis. Jangan menjalankan workflow manual maupun script secara langsung.

Rujukan operasional tunggal adalah [runbook Production → Test terbaru](https://github.com/hasanaskari88/tka-platform-migration/blob/main/docs/procedures/dynamic-production-to-test-sync.md). Periksa peringatan paling atas sebelum penggunaan. Status hanya boleh berubah menjadi READY melalui pembaruan bertanggal yang menyertakan commit implementasi terintegrasi, hasil review, dan hasil pemeriksaan shell/static. Tidak ada perubahan aplikasi, database, atau deployment pada pembaruan arsip ini.


### Latest sync safety update — 2026-12-10

> **BLOCKED / DO NOT RUN.** The legacy Production → Test script and manual workflow now contain fail-closed guards; they stop before any database connection or write. A new read-only finding also requires Auth export to sanitize transient confirmation/recovery/email/phone-change/reauthentication tokens rather than raw-dumping `auth.users`. The integrated single-transaction Auth + application restore is still pending. See the [latest migration runbook](https://github.com/hasanaskari88/tka-platform-migration/blob/main/docs/procedures/dynamic-production-to-test-sync.md). No Production/Test database writes or website deployment occurred.


### Auth transfer refinement — 2026-12-10

The latest migration runbook now explicitly forbids raw Auth data-only dumps: transient confirmation, recovery, email/phone-change, and reauthentication tokens must be sanitized at source export; generated Auth columns are omitted. UUID-set, trigger, schema, and external-FK guards are required inside the single Test transaction. This remains a design specification only; the sync hard-block is active and no database changes or deployment occurred. [See the authoritative runbook](https://github.com/hasanaskari88/tka-platform-migration/blob/main/docs/procedures/dynamic-production-to-test-sync.md).


### Latest migration implementation checkpoint — 2026-12-10

> **BLOCKED / DO NOT RUN.** The Auth + application integration draft was rejected during structural review after duplicate legacy restore sections were detected. The operational sync script was restored to its clean guarded baseline; direct execution and the manual workflow remain blocked. The next step is isolated draft assembly plus Bash/SQL syntax and disposable-fixture rollback tests. No Production/Test database writes or website deployment occurred. [Authoritative migration runbook](https://github.com/hasanaskari88/tka-platform-migration/blob/main/docs/procedures/dynamic-production-to-test-sync.md).
