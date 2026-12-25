# AFT independent assurance scope

This document is a procurement and evidence brief, not a certification or test report.

## Systems in scope
- Public landing page and Trust Engine web application.
- Authentication, invitation activation, password reset, email verification, MFA and sessions.
- Organisation isolation, RBAC, API keys, institution access requests/grants and revocation.
- Document upload, ClamAV scanning, extraction, preview/download and deduplication.
- Invoices, receivables, reconciliation, Trust Records, exports and audit chains.
- Hosting, database, object/document storage, secrets, email provider and scanner network boundaries.

## Required assessment
1. Threat model and architecture/data-flow review.
2. Authenticated and unauthenticated application penetration test.
3. Cross-tenant IDOR and privilege-escalation testing.
4. File upload testing: MIME confusion, polyglots, archive bombs, parser exploitation, scanner bypass and oversized inputs.
5. CSRF, session fixation, cookie, password-reset token replay/expiry and MFA recovery testing.
6. API-key scope and revocation testing.
7. SSRF and outbound integration URL validation review.
8. SQL injection, XSS, CSP, security headers, dependency and container image review.
9. Rate-limit bypass, denial-of-service resilience and sensitive-data leakage review.
10. Backup restore, audit integrity and incident-response tabletop exercises.

## Evidence to retain
- Scope and rules of engagement.
- Test dates, tester qualifications and tool versions.
- Reproducible findings with severity and affected endpoints.
- Remediation commits and retest evidence.
- Signed final report and written acceptance of residual risks.

AFT must not advertise itself as penetration-tested, ISO 27001 certified, SOC 2 compliant or PCI DSS compliant unless the corresponding independent evidence exists and the scope supports the claim.
