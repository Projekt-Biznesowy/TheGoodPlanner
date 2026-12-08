-- Up Migration
ALTER TABLE role_assignment
  ADD COLUMN student_group_id uuid REFERENCES student_group (id) ON DELETE RESTRICT,
  ADD COLUMN revoked_by uuid REFERENCES app_user (id) ON DELETE RESTRICT,
  ADD COLUMN revoked_at timestamptz;

DELETE FROM role_assignment WHERE NOT active;

UPDATE role_assignment a
SET student_group_id = g.id
FROM student_group g
WHERE a.role = 'starosta'
  AND g.kind = 'DEAN'
  AND g.code = a.scope
  AND (SELECT count(*) FROM student_group d WHERE d.kind = 'DEAN' AND d.code = a.scope) = 1;

DELETE FROM role_assignment WHERE role = 'starosta' AND student_group_id IS NULL;

DELETE FROM role_assignment a
USING role_assignment b
WHERE a.role = b.role
  AND (b.created_at, b.id) < (a.created_at, a.id)
  AND (a.user_id = b.user_id OR a.student_group_id = b.student_group_id);

DROP INDEX role_assignment_active_key;

ALTER TABLE role_assignment DROP COLUMN scope;

ALTER TABLE role_assignment
  ADD CONSTRAINT role_assignment_group_chk
    CHECK ((role = 'starosta') = (student_group_id IS NOT NULL)),
  ADD CONSTRAINT role_assignment_revoked_chk
    CHECK (
      (active AND revoked_by IS NULL AND revoked_at IS NULL)
      OR (NOT active AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL)
    );

CREATE UNIQUE INDEX role_assignment_active_admin_key
  ON role_assignment (user_id) WHERE active AND role = 'admin';

CREATE UNIQUE INDEX role_assignment_active_starosta_user_key
  ON role_assignment (user_id) WHERE active AND role = 'starosta';

CREATE UNIQUE INDEX role_assignment_active_starosta_group_key
  ON role_assignment (student_group_id) WHERE active AND role = 'starosta';

-- Down Migration
ALTER TABLE role_assignment ADD COLUMN scope text;

UPDATE role_assignment a
SET scope = g.code
FROM student_group g
WHERE g.id = a.student_group_id;

DROP INDEX IF EXISTS role_assignment_active_starosta_group_key;
DROP INDEX IF EXISTS role_assignment_active_starosta_user_key;
DROP INDEX IF EXISTS role_assignment_active_admin_key;

ALTER TABLE role_assignment
  DROP CONSTRAINT IF EXISTS role_assignment_revoked_chk,
  DROP CONSTRAINT IF EXISTS role_assignment_group_chk,
  DROP COLUMN revoked_at,
  DROP COLUMN revoked_by,
  DROP COLUMN student_group_id;

CREATE UNIQUE INDEX role_assignment_active_key
  ON role_assignment (user_id, role, scope) NULLS NOT DISTINCT WHERE active;
