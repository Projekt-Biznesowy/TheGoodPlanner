-- Up Migration

CREATE TYPE request_status  AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE plan_entry_type AS ENUM ('ADDED_CLASS', 'HIDDEN_CLASS', 'CUSTOM_CLASS');

-- Group membership with composite FK enforcing one membership per group kind per cohort.
-- (student_group_id, cohort_id, group_kind) references the UNIQUE (id, cohort_id, kind)
-- key on student_group so the DB can verify the kind matches what is recorded there.
CREATE TABLE group_membership (
  id               uuid      PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid      NOT NULL REFERENCES app_user     (id) ON DELETE CASCADE,
  student_group_id uuid      NOT NULL,
  cohort_id        uuid      NOT NULL,
  group_kind       group_kind NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (student_group_id, cohort_id, group_kind)
    REFERENCES student_group (id, cohort_id, kind) ON DELETE RESTRICT,
  -- SCRUM-50 AC1: one membership per group kind per cohort per user
  UNIQUE (user_id, cohort_id, group_kind)
);

CREATE INDEX group_membership_user_idx  ON group_membership (user_id);
CREATE INDEX group_membership_group_idx ON group_membership (student_group_id);

-- Request to move from one student group to another (same kind, same cohort).
CREATE TABLE group_change_request (
  id            uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid           NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  cohort_id     uuid           NOT NULL,
  group_kind    group_kind     NOT NULL,
  from_group_id uuid           NOT NULL,
  to_group_id   uuid           NOT NULL,
  status        request_status NOT NULL DEFAULT 'PENDING',
  decided_by    uuid           REFERENCES app_user (id) ON DELETE SET NULL,
  decided_at    timestamptz,
  reason        text,
  created_at    timestamptz    NOT NULL DEFAULT now(),
  CHECK (from_group_id <> to_group_id),
  FOREIGN KEY (from_group_id, cohort_id, group_kind)
    REFERENCES student_group (id, cohort_id, kind) ON DELETE RESTRICT,
  FOREIGN KEY (to_group_id, cohort_id, group_kind)
    REFERENCES student_group (id, cohort_id, kind) ON DELETE RESTRICT
);

CREATE INDEX group_change_request_user_idx ON group_change_request (user_id);

-- Per-user plan customisation: hidden, added, or manually edited occurrences.
-- Future migration: add MAKEUP type, replacement_occurrence_id, request_id.
CREATE TABLE plan_entry (
  id                  uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid            NOT NULL REFERENCES app_user        (id) ON DELETE CASCADE,
  entry_type          plan_entry_type NOT NULL,
  class_series_id     uuid            REFERENCES class_series    (id) ON DELETE CASCADE,
  class_occurrence_id uuid            REFERENCES class_occurrence (id) ON DELETE CASCADE,
  custom_title        text,
  custom_weekday      smallint        CHECK (custom_weekday BETWEEN 1 AND 7),
  custom_start_time   time,
  custom_end_time     time,
  custom_room         text,
  custom_note         text,
  created_at          timestamptz     NOT NULL DEFAULT now(),
  CHECK (custom_end_time > custom_start_time),
  CHECK (
    (entry_type IN ('ADDED_CLASS', 'HIDDEN_CLASS')
      AND (class_series_id IS NOT NULL OR class_occurrence_id IS NOT NULL)
      AND custom_title IS NULL
      AND custom_weekday IS NULL
      AND custom_start_time IS NULL
      AND custom_end_time IS NULL
      AND custom_room IS NULL
      AND custom_note IS NULL)
    OR
    (entry_type = 'CUSTOM_CLASS'
      AND class_series_id IS NULL
      AND class_occurrence_id IS NULL
      AND custom_title IS NOT NULL
      AND custom_weekday IS NOT NULL
      AND custom_start_time IS NOT NULL
      AND custom_end_time IS NOT NULL)
  )
);

CREATE INDEX plan_entry_user_idx ON plan_entry (user_id);

-- Down Migration

DROP INDEX IF EXISTS plan_entry_user_idx;
DROP TABLE IF EXISTS plan_entry;
DROP INDEX IF EXISTS group_change_request_user_idx;
DROP TABLE IF EXISTS group_change_request;
DROP INDEX IF EXISTS group_membership_group_idx;
DROP INDEX IF EXISTS group_membership_user_idx;
DROP TABLE IF EXISTS group_membership;
DROP TYPE IF EXISTS plan_entry_type;
DROP TYPE IF EXISTS request_status;
