# SME workspace — phases 1–3

This change set extends the existing Trust Engine rather than creating a second database or replacing the current dashboard.

## Phase 1 — SME operating workflow

- Added a guided Getting Started page with a progress checklist for business registration, profile completion, evidence uploads, invoice/receivables setup, Trust Record generation and institution sharing.
- Added an editable business profile. Changes continue through the existing PATCH endpoint and business history/audit trail.
- Added multi-file document upload. Each file is sent through the existing one-file upload endpoint independently, preserving the existing hashing, deduplication and extraction process.
- Added a document-to-draft-invoice flow. It pre-fills the extracted invoice number, issue date, due date, currency, totals, tax and PO number; requires human review; attaches the source document; and saves the invoice as `draft`, not issued or verified.
- Added a receivables ledger with overdue indicators and currency-separated outstanding totals. Users can update invoice terms/status; payments remain a separate evidence-recording workflow.

## Phase 2 — Trust and data-sharing controls

- Added an institution directory for business administrators.
- Added institution-initiated, scope-limited access requests. A request remains `pending` until the SME owner approves it.
- Added SME controls to grant, approve, decline and revoke access, with purpose, scopes and optional expiry.
- Enforced ownership checks when revoking or approving a grant. A business administrator cannot change another business's grants.
- Direct grants are restricted to active institution organisations. Access changes are written to the audit trail.

## Phase 3 — Usability and account controls

- Added organisation team management: invitations, role changes and account disable/re-enable.
- Added server-side organisation role boundaries so a business organisation cannot assign institution roles and vice versa.
- Added password change with confirmation in the UI; the existing password endpoint revokes other sessions.
- Added an organisation data export for accessible business profiles, invoice records, document metadata, counterparties and transaction records. Original files and secrets are intentionally excluded.
- Added responsive layout adjustments for the new SME workflows.
- Added a MySQL-backed GitHub Actions integration-test workflow and regression tests for draft invoices, access approvals, tenant isolation and role boundaries.

## Important boundaries still requiring external setup or governance

These are not honestly markable as complete by code changes alone:

- Transactional email delivery for invitations, password resets, email verification and notifications. Invitations currently produce a single-use activation link that an administrator must share securely.
- Password-reset and email-verification delivery flows need an approved mail provider, sender domain, templates and abuse controls.
- Malware scanning needs a deployed scanner/service and an operational fail-closed policy.
- Backup retention configuration and a restore drill must be verified with the managed database provider.
- Data-retention schedules, deletion requests and legal holds need an approved policy before destructive controls are exposed.
- Production monitoring, alert routing, WAF/rate limiting and independent penetration testing require the hosting/security environment and external review.
- Rwanda data-protection review and any required regulatory/legal assessment need qualified local counsel.

## Verification status

The integration tests added here require a MySQL 8 service. They have not been executed in the ChatGPT working environment. The new GitHub Actions workflow is intended to run them on pushes and pull requests. Do not treat this branch as production-approved until that workflow passes and the external production gates above are completed.
