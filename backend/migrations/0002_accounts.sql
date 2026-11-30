-- Up Migration
CREATE TABLE app_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  base_role text NOT NULL CHECK (base_role IN ('student', 'lecturer')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX app_user_email_lower_key ON app_user (lower(email));

CREATE TABLE role_assignment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('starosta', 'admin')),
  scope text,
  assigned_by uuid REFERENCES app_user (id) ON DELETE RESTRICT,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX role_assignment_user_idx ON role_assignment (user_id) WHERE active;

CREATE UNIQUE INDEX role_assignment_active_key ON role_assignment (user_id, role, scope) NULLS NOT DISTINCT WHERE active;

-- Down Migration
DROP TABLE IF EXISTS role_assignment;
DROP TABLE IF EXISTS app_user;
