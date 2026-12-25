# AFT production infrastructure runbook

## Deployment prerequisites
- Production environment variables: DATABASE_URL, PUBLIC_ORIGIN, APP_ENCRYPTION_KEY, RESEND_API_KEY, EMAIL_FROM, UPLOAD_SCANNER_HOST and UPLOAD_SCANNER_PORT.
- EMAIL_REQUIRED and UPLOAD_SCAN_REQUIRED default to true in production. Do not disable these as a shortcut.
- ClamAV clamd must be reachable over a private network only. Confirm signature database updates and service health.
- Set TRUST_PROXY_HOPS to the actual reverse-proxy topology; never trust arbitrary forwarded headers.
- A shared Upstash Redis REST limiter is now supported via UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. Configure UPSTASH_REDIS_REQUIRED=true to fail closed if shared limiting is unavailable. Until configured, rate limiting remains process-local; keep one API replica or add shared Cloudflare/WAF rate limiting before scaling horizontally.

## Operational monitoring
Alert on repeated 5xx responses, failed logins, lockouts, email-provider failures, scanner unavailability/detections, failed extraction jobs, database pool saturation, audit-chain verification failures and unusual export volume. Logs must include request IDs but must not contain passwords, raw tokens, API keys or document contents.

## Backups and recovery
The application does not schedule database backups. The operator must confirm provider backup frequency, retention, point-in-time recovery, encryption and region. Record approved RPO/RTO. Restore a recent backup into an isolated environment; verify document_blobs, audit_logs, audit_chain_heads and trust_records; run audit-chain and Trust Record integrity checks; record evidence and duration. A backup configuration without a restore drill is not a verified recovery capability.

## Release and rollback
1. Review migration SQL and deploy to a production-like clone.
2. Back up before schema changes.
3. Deploy one instance and monitor health/readiness and job queues.
4. Smoke-test login, invitation, password reset, email verification, clean upload, blocked upload when scanner unavailable, data export, access grant/revocation and audit verification.
5. Keep previous image/checkpoint and migration rollback plan available. Never reverse a migration that would destroy customer records without an approved recovery plan.
