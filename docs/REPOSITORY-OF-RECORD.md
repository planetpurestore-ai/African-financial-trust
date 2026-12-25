# Repository of record and deployment ownership

**Decision recorded: 25 December 2026**

## Canonical source

The sole authoritative source repository for African Financial Trust is:

- Repository: https://github.com/planetpurestore-ai/African-financial-trust
- Default branch: `main`
- Trust Engine source repository: this repository's `main` branch.
- Application files currently exist at both the repository root and under `trust-engine/`; the checked `package.json`, `Dockerfile`, `src/server.js` and `.env.example` have identical Git blob SHAs in both locations. Treat these as mirrored copies, not separate applications. Keep them synchronised until the Manus build context is confirmed.
- The deployment guide specifies the repository-root Dockerfile as the container entry point; do not change the Manus build root or remove either copy without checking the actual Manus project configuration.
- Public landing page source: repository root
- Trust Engine live URL recorded by the project: https://aftengine-dgfbrcn2.manus.space
- Landing page: https://africanfinancialtrust.pages.dev/

The production-readiness work and SME workflow work were merged into this repository's `main`. The production-readiness merge is `3af23e5a4172362238b997893c26f41245a045b5`; the SME workflow merge is `c004fd4707cae83fa5ecc561322fe3c9705bbb85`. The CI workflow for the production-readiness merge completed successfully.

## Status of the similarly named repository

https://github.com/planetpurestore-ai/African-financial-trust-engine is a historical Python/FastAPI prototype. Its README describes SQLite/PostgreSQL-era prototype routes and its default branch is not the source used by the current Node.js/Express + MySQL Trust Engine in the canonical repository.

It must not be treated as the current production codebase. Do not merge its Python application into the canonical Node application, and do not deploy it as a replacement for the Manus-hosted Trust Engine. Keep it available as historical reference until the owner explicitly decides to archive or delete it.

## Hosting inventory and interpretation

- **Manus:** project documentation identifies this as the hosted Trust Engine runtime. The documented published checkpoint is `15b3f6fc1916537129ec5a05c4f1c697fe4e8221` (24 November 2026). A GitHub merge does not publish a new Manus checkpoint. A new Manus publication and live smoke test are still required before claiming that the December code is live.
- **Cloudflare Pages:** hosts the separate public landing page. It is not the Trust Engine API/database runtime.
- **Render:** the connected account contains multiple historical services pointing at `African-financial-trust-engine`, including a service tracking the old `build/authenticated-trust-engine-app` branch. These services are legacy experiments, not the canonical production deployment. Do not trigger a deploy, change their repository, or point customer traffic at them as part of this reconciliation.
- **Railway:** the connected AFT project has an offline Trust Engine service and offline PostgreSQL service, with no volumes or configured shared variables reported. It is not the active production runtime and must not be used as a fallback without a separate deployment plan.

## Deployment rule from now on

1. Make application changes in `planetpurestore-ai/African-financial-trust` on `main` through reviewed branches/PRs. Keep the root and `trust-engine/` mirrored application files identical; use the repository's deployment guide to preserve the current build context.
2. Run the repository's CI and review the exact commit intended for release.
3. Publish that exact reviewed checkpoint through the Manus project, using its established container and managed TiDB configuration.
4. Verify the live `/health`, `/ready`, login, document upload/scan, and representative SME-to-institution workflows after publication.
5. Keep Cloudflare landing-page publication separate.
6. Do not deploy from the legacy Python repository or the old Render branches.

## Important release caveat

The successful GitHub CI run proves the merged repository commit passed the configured workflow. It does not prove that the Manus runtime has been updated, that external email/ClamAV/Redis services are configured, or that a production security assessment has occurred. The current release still requires the external setup and validation listed in `docs/PRODUCTION-READINESS.md`, `docs/INFRASTRUCTURE-RUNBOOK.md`, `docs/GOVERNANCE-OPERATIONS.md`, and `docs/INDEPENDENT-ASSURANCE.md`.
