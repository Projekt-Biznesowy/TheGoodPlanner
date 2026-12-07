-- Up Migration

-- ─── Enums ────────────────────────────────────────────────────────────────────

CREATE TYPE change_kind AS ENUM (
  'CANCELLATION',
  'ROOM_CHANGE',
  'TIME_CHANGE',
  'EXTRA_CLASS'
);

CREATE TYPE change_scope AS ENUM (
  'OCCURRENCE',
  'SERIES'
);

CREATE TYPE change_status AS ENUM (
  'ACTIVE',
  'OVERRIDDEN',
  'WITHDRAWN'
);

CREATE TYPE proposal_status AS ENUM (
  'PENDING',
  'ACCEPTED',
  'REJECTED'
);

CREATE TYPE notification_type AS ENUM (
  'CHANGE',
  'REMINDER',
  'ROLE',
  'ROOM_PROPOSAL',
  'PROPOSAL_DECISION',
  'GROUP_MESSAGE'
);

CREATE TYPE outbox_status AS ENUM (
  'PENDING',
  'SENT',
  'FAILED'
);

-- ─── Changes ──────────────────────────────────────────────────────────────────

-- Starosta room change proposal for one occurrence or a whole series.
CREATE TABLE room_proposal (
  id                  uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
  class_occurrence_id uuid            REFERENCES class_occurrence (id) ON DELETE CASCADE,
  class_series_id     uuid            REFERENCES class_series     (id) ON DELETE CASCADE,
  proposed_by         uuid            NOT NULL REFERENCES app_user (id) ON DELETE RESTRICT,
  proposed_room_id    uuid            NOT NULL REFERENCES room     (id) ON DELETE RESTRICT,
  comment             text,
  status              proposal_status NOT NULL DEFAULT 'PENDING',
  decided_by          uuid            REFERENCES app_user (id) ON DELETE SET NULL,
  decided_at          timestamptz,
  created_at          timestamptz     NOT NULL DEFAULT now(),
  CHECK ((class_occurrence_id IS NOT NULL) <> (class_series_id IS NOT NULL))
);

CREATE INDEX room_proposal_status_idx ON room_proposal (status, created_at);

-- Lecturer schedule change notice (direct or from an accepted room_proposal).
CREATE TABLE change_notice (
  id                  uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                change_kind   NOT NULL,
  scope               change_scope  NOT NULL,
  class_occurrence_id uuid          REFERENCES class_occurrence (id) ON DELETE CASCADE,
  class_series_id     uuid          REFERENCES class_series     (id) ON DELETE CASCADE,
  author_id           uuid          NOT NULL REFERENCES app_user (id) ON DELETE RESTRICT,
  proposal_id         uuid          REFERENCES room_proposal (id) ON DELETE SET NULL,
  new_room_id         uuid          REFERENCES room          (id) ON DELETE RESTRICT,
  new_date            date,
  new_start_time      time,
  new_end_time        time,
  comment             text,
  status              change_status NOT NULL DEFAULT 'ACTIVE',
  created_at          timestamptz   NOT NULL DEFAULT now(),
  CHECK (
    (scope = 'OCCURRENCE' AND class_occurrence_id IS NOT NULL AND class_series_id IS NULL)
    OR
    (scope = 'SERIES' AND class_series_id IS NOT NULL AND class_occurrence_id IS NULL)
  ),
  CHECK (
    (new_start_time IS NULL AND new_end_time IS NULL)
    OR
    (new_start_time IS NOT NULL AND new_end_time IS NOT NULL AND new_end_time > new_start_time)
  )
);

CREATE INDEX change_notice_occurrence_idx
  ON change_notice (class_occurrence_id)
  WHERE class_occurrence_id IS NOT NULL;

CREATE INDEX change_notice_series_idx
  ON change_notice (class_series_id)
  WHERE class_series_id IS NOT NULL;

CREATE INDEX change_notice_status_idx ON change_notice (status);

-- Only ACTIVE -> OVERRIDDEN and ACTIVE -> WITHDRAWN status transitions are allowed.
CREATE FUNCTION enforce_change_notice_status_transition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'ACTIVE' AND NEW.status IN ('OVERRIDDEN', 'WITHDRAWN') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid change_notice status transition from % to %', OLD.status, NEW.status
    USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER change_notice_status_transition_trg
  BEFORE UPDATE ON change_notice
  FOR EACH ROW
  EXECUTE FUNCTION enforce_change_notice_status_transition();

-- ─── Notifications & Group Messages ───────────────────────────────────────────

-- Announcement posted by a starosta or lecturer to a student group or class series.
CREATE TABLE group_message (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id        uuid        NOT NULL REFERENCES app_user (id) ON DELETE RESTRICT,
  student_group_id uuid        REFERENCES student_group (id) ON DELETE CASCADE,
  class_series_id  uuid        REFERENCES class_series  (id) ON DELETE CASCADE,
  body             text        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((student_group_id IS NOT NULL) <> (class_series_id IS NOT NULL))
);

-- Single-recipient in-app notification inbox entry with read timestamp.
CREATE TABLE notification (
  id               uuid              PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid              NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  type             notification_type NOT NULL,
  change_notice_id uuid              REFERENCES change_notice (id) ON DELETE SET NULL,
  room_proposal_id uuid              REFERENCES room_proposal (id) ON DELETE SET NULL,
  group_message_id uuid              REFERENCES group_message (id) ON DELETE SET NULL,
  title            text              NOT NULL,
  body             text,
  read_at          timestamptz,
  created_at       timestamptz       NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(change_notice_id, room_proposal_id, group_message_id) <= 1)
);

CREATE INDEX notification_user_read_idx ON notification (user_id, read_at);

-- Expo Push device token per user.
CREATE TABLE push_token (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
  token        text        NOT NULL,
  device_name  text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (token)
);

CREATE INDEX push_token_user_idx ON push_token (user_id);

-- Transactional outbox queue drained by the Expo Push worker.
CREATE TABLE outbox_event (
  id              uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid          NOT NULL REFERENCES notification (id) ON DELETE CASCADE,
  payload         jsonb         NOT NULL,
  status          outbox_status NOT NULL DEFAULT 'PENDING',
  attempts        smallint      NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_attempt_at timestamptz,
  next_attempt_at timestamptz,
  created_at      timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX outbox_event_pending_idx
  ON outbox_event (status, next_attempt_at)
  WHERE status = 'PENDING';

-- Down Migration

DROP INDEX IF EXISTS outbox_event_pending_idx;
DROP TABLE IF EXISTS outbox_event;

DROP INDEX IF EXISTS push_token_user_idx;
DROP TABLE IF EXISTS push_token;

DROP INDEX IF EXISTS notification_user_read_idx;
DROP TABLE IF EXISTS notification;

DROP TABLE IF EXISTS group_message;

DROP TRIGGER IF EXISTS change_notice_status_transition_trg ON change_notice;
DROP FUNCTION IF EXISTS enforce_change_notice_status_transition();

DROP INDEX IF EXISTS change_notice_status_idx;
DROP INDEX IF EXISTS change_notice_series_idx;
DROP INDEX IF EXISTS change_notice_occurrence_idx;
DROP TABLE IF EXISTS change_notice;

DROP INDEX IF EXISTS room_proposal_status_idx;
DROP TABLE IF EXISTS room_proposal;

DROP TYPE IF EXISTS outbox_status;
DROP TYPE IF EXISTS notification_type;
DROP TYPE IF EXISTS proposal_status;
DROP TYPE IF EXISTS change_status;
DROP TYPE IF EXISTS change_scope;
DROP TYPE IF EXISTS change_kind;
