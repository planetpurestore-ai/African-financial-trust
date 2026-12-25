# AFT production readiness — five workstreams

Status labels must remain distinct: implemented (code exists), configured (production service/credentials active), verified (tested in deployed environment), independently assured (reviewed by an external party).

## 1. Transactional email
- Resend provider adapter and invitation, password-reset and email-verification messages are implemented. Configure a verified sender domain, API key, SPF/DKIM/DMARC and monitored sender address.
- Required journeys: invitation, email verification, password reset, security alerts and delivery-failure handling.
- Never return raw activation/reset tokens to API clients when delivery succeeds. Password-reset responses must not reveal whether an account exists.
- Do not enable EMAIL_REQUIRED until provider credentials and sender verification are in place.

## 2. Upload security
- MIME allowlist, size cap, signature checks and private database blob storage are useful but are not malware protection.
- ClamAV clamd INSTREAM adapter is an integration point. Set UPLOAD_SCAN_REQUIRED=true and configure a private scanner host before accepting real SME evidence. Required mode must reject uploads when scanner is unavailable.
- Keep scanner network access private, signatures updated and scanner health monitored. Test archive bombs, malformed PDFs, oversized workbooks and polyglot files.

## 3. Data governance
- Approve a record-by-record retention schedule, lawful purpose, controller/processor roles, data-subject request process, legal holds, cross-border transfer basis and deletion evidence.
- Do not run destructive retention against financial evidence until counsel and data owners approve retention and legal-hold rules.
- Cover access, correction, export, restriction, erasure where legally permissible, breach response and vendor/subprocessor inventory.
- Database tables and policy documents alone do not establish legal compliance.

## 4. Infrastructure
- Production needs HTTPS, WAF/edge rate limiting, trusted-proxy configuration, secret manager, private database/scanner networking, encrypted backups, central logs, alerting and tested restores.
- Rate limiting currently uses process memory and is not shared across replicas. Keep one API replica or use shared edge limiting until a distributed limiter is configured.
- Confirm point-in-time recovery, backup retention, restore RTO/RPO, storage encryption and region/data-residency settings in the actual provider account.
- Run migrations as a controlled release step; do not rely on unreviewed destructive startup migrations.

## 5. Independent assurance
- Prepare threat model, asset/data-flow map, tenant-isolation matrix, dependency scan, secure configuration review, incident-response plan and evidence bundle.
- External penetration test must cover authentication, session/CSRF, tenant boundaries, access grants, document upload/download, API keys, exports, audit logs and rate-limit bypass.
- Track findings, remediate, retest and retain signed report. Do not claim ISO 27001, SOC 2, PCI DSS or penetration-test completion without evidence.

## Release gates
1. Provider accounts and secrets configured in production.
2. CI passes; migrations applied to production-like database.
3. Scanner required and reachable; clean and infected test files behave correctly.
4. Email journeys tested end-to-end and sender authentication passes.
5. Governance schedule approved and request/hold processes rehearsed.
6. Backups restored in isolation; audit and Trust Record integrity verified.
7. External penetration test completed and critical/high findings closed.
8. Production smoke test and rollback procedure recorded.
