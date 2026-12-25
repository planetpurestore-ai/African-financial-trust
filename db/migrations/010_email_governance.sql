-- 010: email verification, password reset and governance records
SET NAMES utf8mb4;
ALTER TABLE users ADD COLUMN email_verified_at DATETIME(3) NULL AFTER status;
CREATE TABLE IF NOT EXISTS auth_email_tokens (
 id CHAR(26) NOT NULL PRIMARY KEY, user_id CHAR(26) NOT NULL, purpose VARCHAR(32) NOT NULL,
 token_hash CHAR(64) NOT NULL, expires_at DATETIME(3) NOT NULL, used_at DATETIME(3) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), UNIQUE KEY uq_auth_email_token_hash(token_hash),
 KEY idx_auth_email_tokens_user(user_id,purpose,created_at), KEY idx_auth_email_tokens_expiry(expires_at),
 CONSTRAINT fk_auth_email_tokens_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT chk_auth_email_token_purpose CHECK(purpose IN ('email_verification','password_reset'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS data_subject_requests (
 id CHAR(26) NOT NULL PRIMARY KEY, org_id CHAR(26) NOT NULL, requested_by_user_id CHAR(26) NULL,
 subject_email VARCHAR(255) NOT NULL, request_type VARCHAR(32) NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'received',
 received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), due_at DATETIME(3) NULL, completed_at DATETIME(3) NULL,
 resolution_notes TEXT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 KEY idx_dsr_org_status(org_id,status,received_at),
 CONSTRAINT fk_dsr_org FOREIGN KEY(org_id) REFERENCES organisations(id) ON DELETE CASCADE,
 CONSTRAINT fk_dsr_user FOREIGN KEY(requested_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
 CONSTRAINT chk_dsr_type CHECK(request_type IN ('access','export','rectification','erasure','restriction','objection')),
 CONSTRAINT chk_dsr_status CHECK(status IN ('received','identity_check','in_progress','on_hold','completed','rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS legal_holds (
 id CHAR(26) NOT NULL PRIMARY KEY, org_id CHAR(26) NOT NULL, entity_type VARCHAR(40) NOT NULL, entity_id CHAR(26) NOT NULL,
 reason VARCHAR(1000) NOT NULL, starts_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), ends_at DATETIME(3) NULL,
 released_at DATETIME(3) NULL, created_by_user_id CHAR(26) NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 KEY idx_legal_holds_entity(org_id,entity_type,entity_id,released_at),
 CONSTRAINT fk_legal_holds_org FOREIGN KEY(org_id) REFERENCES organisations(id) ON DELETE CASCADE,
 CONSTRAINT fk_legal_holds_user FOREIGN KEY(created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS retention_policies (
 id CHAR(26) NOT NULL PRIMARY KEY, org_id CHAR(26) NOT NULL, record_type VARCHAR(48) NOT NULL,
 retention_days INT NOT NULL, legal_basis VARCHAR(1000) NOT NULL, active TINYINT(1) NOT NULL DEFAULT 0,
 approved_by_user_id CHAR(26) NULL, approved_at DATETIME(3) NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_retention_org_type(org_id,record_type),
 CONSTRAINT fk_retention_org FOREIGN KEY(org_id) REFERENCES organisations(id) ON DELETE CASCADE,
 CONSTRAINT fk_retention_user FOREIGN KEY(approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
 CONSTRAINT chk_retention_days CHECK(retention_days BETWEEN 30 AND 36500)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
