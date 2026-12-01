-- Up Migration

-- ─── Enums ────────────────────────────────────────────────────────────────────

CREATE TYPE study_degree AS ENUM ('FIRST', 'SECOND');
CREATE TYPE study_mode   AS ENUM ('FULL_TIME', 'PART_TIME');
CREATE TYPE group_kind   AS ENUM ('DEAN', 'EXERCISE', 'LAB', 'LANGUAGE', 'ELECTIVE', 'OTHER');
CREATE TYPE class_type   AS ENUM (
  'LECTURE', 'EXERCISE', 'LAB', 'PROJECT', 'SEMINAR',
  'LANGUAGE', 'PE', 'LECTURE_LAB', 'LECTURE_EXERCISE'
);
CREATE TYPE delivery_mode       AS ENUM ('IN_PERSON', 'ONLINE');
CREATE TYPE recurrence          AS ENUM ('WEEKLY', 'WEEK_A', 'WEEK_B', 'SELECTED_DATES');
CREATE TYPE occurrence_status   AS ENUM ('SCHEDULED', 'CHANGED', 'CANCELLED');
CREATE TYPE import_status       AS ENUM ('IN_PROGRESS', 'COMPLETED', 'ERROR');

-- ─── University structure ──────────────────────────────────────────────────────

CREATE TABLE faculty (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code)
);

CREATE TABLE field_of_study (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES faculty (id) ON DELETE RESTRICT,
  name       text NOT NULL,
  degree     study_degree NOT NULL,
  study_mode study_mode   NOT NULL,
  created_at timestamptz  NOT NULL DEFAULT now(),
  UNIQUE (faculty_id, name, degree, study_mode)
);

-- A cohort = one field × academic_year × semester × specialization.
-- Stable across re-imports; student_group and group_membership are never deleted
-- by a re-import.  plan_version is bumped on every plan-changing event and used
-- by the app to decide whether to fetch a new copy (offline sync).
CREATE TABLE cohort (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_of_study_id uuid NOT NULL REFERENCES field_of_study (id) ON DELETE RESTRICT,
  academic_year     text NOT NULL,
  semester          smallint NOT NULL CHECK (semester >= 1),
  specialization    text,                   -- NULL for the base programme
  plan_hash         text,                   -- current effective plan hash
  plan_version      integer NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (field_of_study_id, academic_year, semester, specialization)
);

CREATE INDEX cohort_plan_version_idx ON cohort (plan_version);

-- Student group with optional parent (self-reference for subgroups, e.g. GL5 → C3).
-- (id, cohort_id) and (id, cohort_id, kind) are unique so subgroups, class_series,
-- and group_membership can reference them as composite FKs to enforce cohort/kind consistency.
CREATE TABLE student_group (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id       uuid NOT NULL REFERENCES cohort (id) ON DELETE RESTRICT,
  parent_group_id uuid,
  code            text NOT NULL,
  kind            group_kind NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cohort_id, code),
  UNIQUE (id, cohort_id),
  UNIQUE (id, cohort_id, kind),   -- composite target for group_membership FK
  CHECK (parent_group_id <> id),
  FOREIGN KEY (parent_group_id, cohort_id)
    REFERENCES student_group (id, cohort_id) ON DELETE RESTRICT
);

CREATE TABLE subject (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  code       text NOT NULL,         -- auto-generated acronym, e.g. JIPP; suffixed on collision
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name)
);

CREATE INDEX subject_code_idx ON subject (code);

CREATE TABLE room (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code)
);

-- A lecturer record from the import, optionally linked to an app_user after
-- sign-up.  Co-lecturers stored as one display_name string for MVP.
CREATE TABLE lecturer (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES app_user (id) ON DELETE SET NULL,
  first_name   text NOT NULL,
  last_name    text NOT NULL,
  display_name text NOT NULL,       -- exact parsed string, used for display
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX lecturer_name_idx    ON lecturer (last_name, first_name);
CREATE INDEX lecturer_user_id_idx ON lecturer (user_id) WHERE user_id IS NOT NULL;

-- ─── Schedule ─────────────────────────────────────────────────────────────────

-- One XLSX import with file metadata, counts and an optional raw blob
-- (Render's free tier has no persistent disk).
CREATE TABLE plan_import (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id     uuid NOT NULL REFERENCES cohort (id) ON DELETE RESTRICT,
  uploaded_by   uuid NOT NULL REFERENCES app_user (id) ON DELETE RESTRICT,
  status        import_status NOT NULL DEFAULT 'IN_PROGRESS',
  file_name     text NOT NULL,
  file_size     integer NOT NULL CHECK (file_size > 0),
  file_sha256   text NOT NULL,
  file_bytes    bytea,                        -- optional blob
  new_count     integer NOT NULL DEFAULT 0,
  changed_count integer NOT NULL DEFAULT 0,
  conflict_count integer NOT NULL DEFAULT 0,
  report        jsonb,                        -- per-row error/warning detail
  created_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz,
  UNIQUE (id, cohort_id)
);

-- A recurring class series from the imported plan.
-- Composite FKs to plan_import and student_group enforce that both belong to
-- the same cohort_id as the series.
CREATE TABLE class_series (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_import_id  uuid NOT NULL,
  cohort_id       uuid NOT NULL REFERENCES cohort       (id) ON DELETE RESTRICT,
  subject_id      uuid NOT NULL REFERENCES subject      (id) ON DELETE RESTRICT,
  student_group_id uuid,
  lecturer_id     uuid         REFERENCES lecturer      (id) ON DELETE SET NULL,
  room_id         uuid         REFERENCES room          (id) ON DELETE SET NULL,
  class_type      class_type   NOT NULL,
  class_type_raw  text,                   -- original code: W, L, C, W+L, WF …
  weekday         smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time      time NOT NULL,
  end_time        time NOT NULL,
  delivery_mode   delivery_mode NOT NULL,
  recurrence      recurrence    NOT NULL,
  recurrence_note text,                   -- e.g. "bez 06.10", "I połowa", date list
  source_key      text,                   -- stable identifier for re-import matching
  teams_link      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  FOREIGN KEY (plan_import_id, cohort_id)
    REFERENCES plan_import (id, cohort_id) ON DELETE RESTRICT,
  FOREIGN KEY (student_group_id, cohort_id)
    REFERENCES student_group (id, cohort_id) ON DELETE RESTRICT
);

-- Unique source_key per cohort per semester (SCRUM-50 AC1).
CREATE UNIQUE INDEX class_series_source_key_idx
  ON class_series (cohort_id, source_key)
  WHERE source_key IS NOT NULL;

CREATE INDEX class_series_subject_type_idx ON class_series (subject_id, class_type);
CREATE INDEX class_series_group_idx        ON class_series (student_group_id);

-- One concrete meeting of a series.  Holds live values + source_* snapshot from
-- the last import so a re-import can tell an import change from a manual one.
CREATE TABLE class_occurrence (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_series_id     uuid NOT NULL REFERENCES class_series (id) ON DELETE CASCADE,
  date                date NOT NULL,
  start_time          time NOT NULL,
  end_time            time NOT NULL,
  room_id             uuid REFERENCES room (id) ON DELETE SET NULL,
  delivery_mode       delivery_mode    NOT NULL,
  status              occurrence_status NOT NULL DEFAULT 'SCHEDULED',
  has_conflict        boolean NOT NULL DEFAULT false,
  -- snapshot from the last import
  source_start_time   time,
  source_end_time     time,
  source_room_id      uuid REFERENCES room (id) ON DELETE SET NULL,
  source_delivery_mode delivery_mode,
  teams_link          text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE INDEX class_occurrence_date_room_idx    ON class_occurrence (date, room_id);
CREATE INDEX class_occurrence_series_date_idx  ON class_occurrence (class_series_id, date);

-- Down Migration

DROP INDEX IF EXISTS class_occurrence_series_date_idx;
DROP INDEX IF EXISTS class_occurrence_date_room_idx;
DROP TABLE IF EXISTS class_occurrence;
DROP INDEX IF EXISTS class_series_group_idx;
DROP INDEX IF EXISTS class_series_subject_type_idx;
DROP INDEX IF EXISTS class_series_source_key_idx;
DROP TABLE IF EXISTS class_series;
DROP TABLE IF EXISTS plan_import;
DROP INDEX IF EXISTS lecturer_user_id_idx;
DROP INDEX IF EXISTS lecturer_name_idx;
DROP TABLE IF EXISTS lecturer;
DROP TABLE IF EXISTS room;
DROP INDEX IF EXISTS subject_code_idx;
DROP TABLE IF EXISTS subject;
DROP TABLE IF EXISTS student_group;
DROP INDEX IF EXISTS cohort_plan_version_idx;
DROP TABLE IF EXISTS cohort;
DROP TABLE IF EXISTS field_of_study;
DROP TABLE IF EXISTS faculty;
DROP TYPE IF EXISTS import_status;
DROP TYPE IF EXISTS occurrence_status;
DROP TYPE IF EXISTS recurrence;
DROP TYPE IF EXISTS delivery_mode;
DROP TYPE IF EXISTS class_type;
DROP TYPE IF EXISTS group_kind;
DROP TYPE IF EXISTS study_mode;
DROP TYPE IF EXISTS study_degree;
