# AFT data-governance operations

## Scope and operating principle
The Trust Engine now provides organisation-scoped tracking endpoints for data-subject requests, draft retention policies and legal holds. These are workflow records; they do not determine the legal answer. The organisation must identify its controller/processor roles and obtain jurisdiction-specific approval before acting on requests or deleting financial evidence.

## API operations
All routes are under /api/v1/system and require an authenticated organisation administrator unless otherwise noted.

- GET/POST /governance/requests — list and register access, export, rectification, erasure, restriction or objection requests.
- PATCH /governance/requests/:id — update request status and resolution notes.
- GET /governance/retention — list the organisation's retention policy drafts.
- PUT /governance/retention/:recordType — create/update a policy draft for documents, invoices, transactions, Trust Records, audit logs, users, reports or integration credentials. Drafts are deliberately inactive.
- GET/POST /governance/legal-holds — list holds and place a hold on an organisation-owned business, document, invoice, transaction, Trust Record or report.
- DELETE /governance/legal-holds/:id — release an active hold. The action is audited.

## Required operator procedure
1. Verify the requester's identity and authority before processing.
2. Record the request, received date, type, scope, responsible owner and statutory deadline.
3. Preserve relevant evidence while legal holds, disputes, financial-record obligations or investigations apply.
4. Export or correct only records within the organisation's authority; verify tenant boundaries.
5. For erasure, determine whether statutory/accounting/audit retention or legal hold overrides deletion. Escalate uncertain cases to counsel.
6. Record the decision and reason; close the request only after the action and evidence are complete.
7. Review overdue requests and active legal holds at least monthly.

## Retention schedule approval
Retention policies are stored as inactive drafts. Do not automate deletion until the data owner and counsel approve each record type, period, lawful basis, event that starts the clock, legal-hold interaction, archival treatment and secure deletion evidence. Do not set a generic period for all financial evidence.
