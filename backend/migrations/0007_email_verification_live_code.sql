-- Up Migration

CREATE UNIQUE INDEX email_verification_live_idx ON email_verification (user_id, purpose) WHERE used_at IS NULL;

-- Down Migration

DROP INDEX IF EXISTS email_verification_live_idx;
