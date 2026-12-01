-- Up Migration
UPDATE app_user
SET email = lower(btrim(email))
WHERE email <> lower(btrim(email));

ALTER TABLE app_user
  ADD CONSTRAINT app_user_email_lower_chk CHECK (email = lower(email) AND email = btrim(email) AND email <> '');

ALTER TABLE app_user
  RENAME COLUMN verified_at TO email_verified_at;

CREATE TABLE email_domain_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain text NOT NULL UNIQUE CHECK (domain = lower(domain) AND domain = btrim(domain) AND domain <> ''),
  role text NOT NULL CHECK (role IN ('student', 'lecturer'))
);

INSERT INTO email_domain_role (domain, role) VALUES
  ('student.pk.edu.pl', 'student'),
  ('doktorant.pk.edu.pl', 'student'),
  ('pk.edu.pl', 'lecturer');

CREATE TABLE email_verification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('email_verify', 'password_reset')),
  code_hash bytea NOT NULL CHECK (octet_length(code_hash) = 32),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (attempts <= max_attempts),
  CHECK (expires_at > created_at)
);

CREATE INDEX email_verification_user_idx ON email_verification (user_id, purpose, used_at);

-- Down Migration
DROP TABLE IF EXISTS email_verification;
DROP TABLE IF EXISTS email_domain_role;
ALTER TABLE app_user RENAME COLUMN email_verified_at TO verified_at;
ALTER TABLE app_user DROP CONSTRAINT IF EXISTS app_user_email_lower_chk;
