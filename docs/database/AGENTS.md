# MVP Database Model (`SCRUM-47`)

> **Target DB:** PostgreSQL 17 (`uuid` primary keys via `gen_random_uuid()`, `timestamptz` timestamps, native `CREATE TYPE ... AS ENUM`).
> **ERD Source:** [erd.dbml](./erd.dbml) · **Vector:** [erd.svg](./erd.svg) · **PNG Export:** [erd.png](./erd.png)

## Context & References
- **Jira ticket:** `SCRUM-47` — `https://projektbiznesowy.atlassian.net/jira/browse/SCRUM-47`
- **Confluence — Encje bazy:** `https://projektbiznesowy.atlassian.net/wiki/spaces/PB/pages/25755665/Encje+bazy+danych`
- **MVP Scope:** [ROADMAP.md](../../ROADMAP.md) · [docs/architecture.md](../architecture.md)

![MVP Entity Relationship Diagram](./schema-erd.svg)

---

## 1. Data Dictionary (24 Tables)

### 1.1 University

#### `faculty`
Represents a Politechnika Krakowska faculty.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `code` | `text` | `UNIQUE`, `NOT NULL` | Short code, e.g. `WIiM` |
| `name` | `text` | `NOT NULL` | Full faculty name |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(code)`
- **Indexes:** PK on `(id)`, unique index on `(code)`

#### `field_of_study`
Represents a degree programme offered within a faculty.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `faculty_id` | `uuid` | FK → `faculty.id`, `NOT NULL` | |
| `name` | `text` | `NOT NULL` | e.g. `Informatyka` |
| `degree` | `study_degree` | `NOT NULL` | `FIRST`, `SECOND` |
| `study_mode` | `study_mode` | `NOT NULL` | `FULL_TIME`, `PART_TIME` |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(faculty_id, name, degree, study_mode)`
- **Indexes:** PK on `(id)`, unique index on `(faculty_id, name, degree, study_mode)`

#### `cohort`
Represents a year–semester–specialization slice of a programme that stays stable across plan re-imports.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `field_of_study_id` | `uuid` | FK → `field_of_study.id`, `NOT NULL` | |
| `academic_year` | `text` | `NOT NULL` | e.g. `2026/2027` |
| `semester` | `smallint` | `NOT NULL` | Semester number (`1`, `2`, `3`…) |
| `specialization` | `text` | `NULL` | e.g. `CY`, `DS`, `SIRR` |
| `plan_hash` | `text` | `NULL` | Effective plan hash for offline sync |
| `plan_version` | `integer` | `NOT NULL`, `DEFAULT 0` | Incremented on every plan change |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(field_of_study_id, academic_year, semester, specialization)`
- **Indexes:** PK on `(id)`, unique index on `(field_of_study_id, academic_year, semester, specialization)`, index on `(plan_version)`

#### `student_group`
Represents a dean, exercise, lab, language, elective, or other student group with optional parent-group hierarchy.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `cohort_id` | `uuid` | FK → `cohort.id`, `NOT NULL` | |
| `parent_group_id` | `uuid` | FK → `student_group.id`, `NULL` | Self-reference for subgroups (e.g. `GL5` → `C3`) |
| `code` | `text` | `NOT NULL` | As parsed (e.g. `GL1`, `C3 (GL5+GL6)`) |
| `kind` | `group_kind` | `NOT NULL` | `DEAN`, `EXERCISE`, `LAB`, `LANGUAGE`, `ELECTIVE`, `OTHER` |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(cohort_id, code)`
- **Indexes:** PK on `(id)`, unique index on `(cohort_id, code)`

#### `subject`
Represents a university course whose short code is auto-generated from the initials of its name.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `name` | `text` | `UNIQUE`, `NOT NULL` | Full course name from the plan |
| `code` | `text` | `NOT NULL` | Auto-generated acronym (e.g. `JIPP`); suffixed on collision |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(name)`
- **Indexes:** PK on `(id)`, unique index on `(name)`, index on `(code)`

#### `room`
Represents a classroom or teaching space identified by its unique code without building or capacity metadata.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `code` | `text` | `UNIQUE`, `NOT NULL` | As parsed (e.g. `L1`, `W1`, `303`, `DS4-SILOWNIA`) |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(code)`
- **Indexes:** PK on `(id)`, unique index on `(code)`

#### `lecturer`
Represents an imported lecturer (or co-lecturer group string in MVP) optionally linked to a registered user account.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NULL` | Linked after lecturer registration |
| `first_name` | `text` | `NOT NULL` | |
| `last_name` | `text` | `NOT NULL` | |
| `display_name` | `text` | `NOT NULL` | Exact parsed string (e.g. `Dec / Dolina (wspólnie)`) |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, index on `(last_name, first_name)`, partial index on `(user_id) WHERE user_id IS NOT NULL`

---

### 1.2 Accounts

#### `app_user`
Represents a registered user account with credentials and email verification status.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `email` | `text` | `UNIQUE`, `NOT NULL` | PK domain email |
| `password_hash` | `text` | `NOT NULL` | Salted bcrypt or argon2 hash |
| `name` | `text` | `NOT NULL` | Display name |
| `email_verified_at` | `timestamptz` | `NULL` | Required before first session |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(email)`
- **Indexes:** PK on `(id)`, unique index on `(email)`

#### `email_domain_role`
Maps a PK email domain to the base role automatically assigned during registration.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `domain` | `text` | `UNIQUE`, `NOT NULL` | e.g. `student.pk.edu.pl`, `doktorant.pk.edu.pl`, `pk.edu.pl` |
| `role` | `user_role` | `NOT NULL` | Base role (`STUDENT` or `LECTURER`) |

- **Unique constraints:** `(domain)`
- **Indexes:** PK on `(id)`, unique index on `(domain)`

#### `email_verification`
Stores hashed one-time codes for account email verification and password reset with attempt limits.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | |
| `purpose` | `verification_purpose` | `NOT NULL` | `EMAIL_VERIFY`, `PASSWORD_RESET` |
| `code_hash` | `text` | `NOT NULL` | Hashed OTP code |
| `attempts` | `smallint` | `NOT NULL`, `DEFAULT 0` | |
| `max_attempts` | `smallint` | `NOT NULL`, `DEFAULT 5` | |
| `expires_at` | `timestamptz` | `NOT NULL` | |
| `used_at` | `timestamptz` | `NULL` | Set when consumed |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, index on `(user_id, purpose, used_at)`

#### `session`
Stores server-side opaque session token hashes with sliding 30-day and absolute 90-day expiration for instant revocation.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | |
| `token_hash` | `text` | `UNIQUE`, `NOT NULL` | Hash of opaque bearer token |
| `expires_at` | `timestamptz` | `NOT NULL` | Sliding 30-day expiry |
| `absolute_expires_at` | `timestamptz` | `NOT NULL` | Hard 90-day cap |
| `revoked_at` | `timestamptz` | `NULL` | Set on sign-out or admin revocation |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `last_used_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(token_hash)`
- **Indexes:** PK on `(id)`, unique index on `(token_hash)`, index on `(user_id)`

#### `role_assignment`
Tracks all active and historical role assignments (both domain-derived base roles and admin-granted roles) with optional cohort or group scope.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | |
| `role` | `user_role` | `NOT NULL` | `STUDENT`, `LECTURER`, `STAROSTA`, `ADMIN` |
| `cohort_id` | `uuid` | FK → `cohort.id`, `NULL` | Scope for year-level `STAROSTA` |
| `student_group_id` | `uuid` | FK → `student_group.id`, `NULL` | Scope for group-level `STAROSTA` |
| `assigned_by` | `uuid` | FK → `app_user.id`, `NULL` | `NULL` for auto-assigned or seeded admin |
| `is_active` | `boolean` | `NOT NULL`, `DEFAULT true` | Deactivated instead of deleted |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `deactivated_at` | `timestamptz` | `NULL` | |

- **Check constraints:**
  - `role = 'STAROSTA'` → `(cohort_id IS NOT NULL) <> (student_group_id IS NOT NULL)` (XOR)
  - `role IN ('STUDENT', 'LECTURER', 'ADMIN')` → `cohort_id IS NULL AND student_group_id IS NULL`
- **Indexes:** PK on `(id)`, index on `(user_id, role, is_active)`

---

### 1.3 Groups

#### `group_membership`
Links a student user to the student groups they belong to.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | |
| `student_group_id` | `uuid` | FK → `student_group.id`, `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(user_id, student_group_id)`
- **Indexes:** PK on `(id)`, unique index on `(user_id, student_group_id)`

#### `group_change_request`
Records a student's request to swap from one group to another for starosta approval.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | Requesting student |
| `from_group_id` | `uuid` | FK → `student_group.id`, `NOT NULL` | Current group |
| `to_group_id` | `uuid` | FK → `student_group.id`, `NOT NULL` | Target group |
| `status` | `request_status` | `NOT NULL`, `DEFAULT 'PENDING'` | `PENDING`, `APPROVED`, `REJECTED` |
| `decided_by` | `uuid` | FK → `app_user.id`, `NULL` | Deciding starosta |
| `decided_at` | `timestamptz` | `NULL` | |
| `reason` | `text` | `NULL` | Optional student comment |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Check constraints:** `from_group_id <> to_group_id`
- **Indexes:** PK on `(id)`

---

### 1.4 Schedule

#### `plan_import`
Logs each XLSX timetable upload with file metadata, optional raw bytes, processing status, summary counts, and a per-row report.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `cohort_id` | `uuid` | FK → `cohort.id`, `NOT NULL` | Target cohort |
| `uploaded_by` | `uuid` | FK → `app_user.id`, `NOT NULL` | Admin user |
| `status` | `import_status` | `NOT NULL`, `DEFAULT 'IN_PROGRESS'` | `IN_PROGRESS`, `COMPLETED`, `ERROR` |
| `file_name` | `text` | `NOT NULL` | |
| `file_size` | `integer` | `NOT NULL` | Bytes |
| `file_sha256` | `text` | `NOT NULL` | |
| `file_bytes` | `bytea` | `NULL` | Optional blob for ephemeral hosts |
| `new_count` | `integer` | `NOT NULL`, `DEFAULT 0` | |
| `changed_count` | `integer` | `NOT NULL`, `DEFAULT 0` | |
| `conflict_count` | `integer` | `NOT NULL`, `DEFAULT 0` | |
| `report` | `jsonb` | `NULL` | Per-row error/warning summary |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `completed_at` | `timestamptz` | `NULL` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`

#### `class_series`
Represents a recurring class series from the imported plan with default schedule attributes, recurrence rule, and optional Teams link.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `plan_import_id` | `uuid` | FK → `plan_import.id`, `NOT NULL` | |
| `subject_id` | `uuid` | FK → `subject.id`, `NOT NULL` | |
| `student_group_id` | `uuid` | FK → `student_group.id`, `NULL` | `NULL` for whole-cohort lectures |
| `lecturer_id` | `uuid` | FK → `lecturer.id`, `NULL` | |
| `room_id` | `uuid` | FK → `room.id`, `NULL` | `NULL` for online classes |
| `class_type` | `class_type` | `NOT NULL` | Normalized enum |
| `class_type_raw` | `text` | `NULL` | Original code (`W`, `L`, `W+L`, `WF`…) |
| `weekday` | `smallint` | `NOT NULL` | `1` (Mon) … `7` (Sun) |
| `start_time` | `time` | `NOT NULL` | |
| `end_time` | `time` | `NOT NULL` | |
| `delivery_mode` | `delivery_mode` | `NOT NULL` | `IN_PERSON`, `ONLINE` |
| `recurrence` | `recurrence` | `NOT NULL` | `WEEKLY`, `WEEK_A`, `WEEK_B`, `SELECTED_DATES` |
| `recurrence_note` | `text` | `NULL` | Raw exceptions (`bez 06.10`, `I połowa`, date lists) |
| `source_key` | `text` | `NULL` | Stable matching key across re-imports |
| `teams_link` | `text` | `NULL` | Optional Teams URL |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, index on `(subject_id, class_type)`, index on `(student_group_id)`

#### `class_occurrence`
Represents a single scheduled class date holding both the live effective values and the `source_*` snapshot from the last import.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `class_series_id` | `uuid` | FK → `class_series.id`, `NOT NULL` | |
| `date` | `date` | `NOT NULL` | Concrete meeting date |
| `start_time` | `time` | `NOT NULL` | Effective start time |
| `end_time` | `time` | `NOT NULL` | Effective end time |
| `room_id` | `uuid` | FK → `room.id`, `NULL` | Effective room |
| `delivery_mode` | `delivery_mode` | `NOT NULL` | Effective mode |
| `status` | `occurrence_status` | `NOT NULL`, `DEFAULT 'SCHEDULED'` | `SCHEDULED`, `CHANGED`, `CANCELLED` |
| `has_conflict` | `boolean` | `NOT NULL`, `DEFAULT false` | Re-import differs from manual change |
| `source_start_time` | `time` | `NULL` | Snapshot from last import |
| `source_end_time` | `time` | `NULL` | Snapshot from last import |
| `source_room_id` | `uuid` | FK → `room.id`, `NULL` | Snapshot from last import |
| `source_delivery_mode` | `delivery_mode` | `NULL` | Snapshot from last import |
| `teams_link` | `text` | `NULL` | Overrides `class_series.teams_link` |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, index on `(date, room_id)`, index on `(class_series_id, date)`

---

### 1.5 Changes & Notifications

#### `change_notice`
Records a schedule change submitted by a lecturer (or generated from an accepted room proposal) for one occurrence or an entire series.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `kind` | `change_kind` | `NOT NULL` | `CANCELLATION`, `ROOM_CHANGE`, `TIME_CHANGE`, `EXTRA_CLASS` |
| `scope` | `change_scope` | `NOT NULL` | `OCCURRENCE`, `SERIES` |
| `class_occurrence_id` | `uuid` | FK → `class_occurrence.id`, `NULL` | Set when `scope = 'OCCURRENCE'` |
| `class_series_id` | `uuid` | FK → `class_series.id`, `NULL` | Set when `scope = 'SERIES'` |
| `author_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | Lecturer |
| `proposal_id` | `uuid` | FK → `room_proposal.id`, `NULL` | Source proposal if accepted |
| `new_room_id` | `uuid` | FK → `room.id`, `NULL` | |
| `new_date` | `date` | `NULL` | |
| `new_start_time` | `time` | `NULL` | |
| `new_end_time` | `time` | `NULL` | |
| `comment` | `text` | `NULL` | |
| `status` | `change_status` | `NOT NULL`, `DEFAULT 'ACTIVE'` | `ACTIVE`, `OVERRIDDEN`, `WITHDRAWN` |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Check constraints:** `(class_occurrence_id IS NOT NULL) <> (class_series_id IS NOT NULL)` matching `scope`
- **Indexes:** PK on `(id)`

#### `room_proposal`
Stores a starosta's room change proposal for an occurrence or series awaiting the lecturer's decision.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `class_occurrence_id` | `uuid` | FK → `class_occurrence.id`, `NULL` | |
| `class_series_id` | `uuid` | FK → `class_series.id`, `NULL` | |
| `proposed_by` | `uuid` | FK → `app_user.id`, `NOT NULL` | Starosta |
| `proposed_room_id` | `uuid` | FK → `room.id`, `NOT NULL` | |
| `comment` | `text` | `NULL` | |
| `status` | `proposal_status` | `NOT NULL`, `DEFAULT 'PENDING'` | `PENDING`, `ACCEPTED`, `REJECTED` |
| `decided_by` | `uuid` | FK → `app_user.id`, `NULL` | Lecturer |
| `decided_at` | `timestamptz` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Check constraints:** `(class_occurrence_id IS NOT NULL) <> (class_series_id IS NOT NULL)`
- **Indexes:** PK on `(id)`

#### `notification`
Represents an in-app notification inbox entry for a single recipient with read timestamp.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | Recipient |
| `type` | `notification_type` | `NOT NULL` | |
| `change_notice_id` | `uuid` | FK → `change_notice.id`, `NULL` | |
| `room_proposal_id` | `uuid` | FK → `room_proposal.id`, `NULL` | |
| `group_message_id` | `uuid` | FK → `group_message.id`, `NULL` | |
| `title` | `text` | `NOT NULL` | |
| `body` | `text` | `NULL` | |
| `read_at` | `timestamptz` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, index on `(user_id, read_at)`

#### `push_token`
Stores a user's Expo Push device token for delivering change signals and notifications.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | |
| `token` | `text` | `UNIQUE`, `NOT NULL` | `ExponentPushToken[…]` |
| `device_name` | `text` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `last_used_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(token)`
- **Indexes:** PK on `(id)`, unique index on `(token)`

#### `outbox_event`
Transactional outbox queue written atomically with domain changes and drained by the Expo Push worker.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `notification_id` | `uuid` | FK → `notification.id`, `NOT NULL` | |
| `payload` | `jsonb` | `NOT NULL` | Expo push payload |
| `status` | `outbox_status` | `NOT NULL`, `DEFAULT 'PENDING'` | `PENDING`, `SENT`, `FAILED` |
| `attempts` | `smallint` | `NOT NULL`, `DEFAULT 0` | |
| `last_attempt_at` | `timestamptz` | `NULL` | |
| `next_attempt_at` | `timestamptz` | `NULL` | Retry backoff timestamp |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, partial index on `(status, next_attempt_at) WHERE status = 'PENDING'`

#### `group_message`
Stores an announcement posted by a starosta or lecturer to a student group or a class series.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `author_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | Starosta or lecturer |
| `student_group_id` | `uuid` | FK → `student_group.id`, `NULL` | Target group |
| `class_series_id` | `uuid` | FK → `class_series.id`, `NULL` | Target class |
| `body` | `text` | `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Check constraints:** `(student_group_id IS NOT NULL) <> (class_series_id IS NOT NULL)`
- **Indexes:** PK on `(id)`

---

### 1.6 Personalization

#### `plan_entry`
Stores per-user plan customizations (added, hidden, or custom classes) on the account; `MAKEUP` is reserved for a future migration.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id`, `NOT NULL` | |
| `entry_type` | `plan_entry_type` | `NOT NULL` | `ADDED_CLASS`, `HIDDEN_CLASS`, `CUSTOM_CLASS` |
| `class_series_id` | `uuid` | FK → `class_series.id`, `NULL` | |
| `class_occurrence_id` | `uuid` | FK → `class_occurrence.id`, `NULL` | |
| `custom_title` | `text` | `NULL` | |
| `custom_weekday` | `smallint` | `NULL` | `1` … `7` |
| `custom_start_time` | `time` | `NULL` | |
| `custom_end_time` | `time` | `NULL` | |
| `custom_room` | `text` | `NULL` | Free text, not FK |
| `custom_note` | `text` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** none
- **Indexes:** PK on `(id)`, index on `(user_id)`

---

## 2. Enums (18 Types)

| Enum | Values |
| --- | --- |
| `study_degree` | `FIRST`, `SECOND` |
| `study_mode` | `FULL_TIME`, `PART_TIME` |
| `group_kind` | `DEAN`, `EXERCISE`, `LAB`, `LANGUAGE`, `ELECTIVE`, `OTHER` |
| `user_role` | `STUDENT`, `LECTURER`, `STAROSTA`, `ADMIN` |
| `verification_purpose` | `EMAIL_VERIFY`, `PASSWORD_RESET` |
| `class_type` | `LECTURE`, `EXERCISE`, `LAB`, `PROJECT`, `SEMINAR`, `LANGUAGE`, `PE`, `LECTURE_LAB`, `LECTURE_EXERCISE` |
| `delivery_mode` | `IN_PERSON`, `ONLINE` |
| `recurrence` | `WEEKLY`, `WEEK_A`, `WEEK_B`, `SELECTED_DATES` |
| `occurrence_status` | `SCHEDULED`, `CHANGED`, `CANCELLED` |
| `change_kind` | `CANCELLATION`, `ROOM_CHANGE`, `TIME_CHANGE`, `EXTRA_CLASS` |
| `change_scope` | `OCCURRENCE`, `SERIES` |
| `change_status` | `ACTIVE`, `OVERRIDDEN`, `WITHDRAWN` |
| `import_status` | `IN_PROGRESS`, `COMPLETED`, `ERROR` |
| `notification_type` | `CHANGE`, `REMINDER`, `ROLE`, `ROOM_PROPOSAL`, `PROPOSAL_DECISION`, `GROUP_MESSAGE` |
| `request_status` | `PENDING`, `APPROVED`, `REJECTED` |
| `proposal_status` | `PENDING`, `ACCEPTED`, `REJECTED` |
| `outbox_status` | `PENDING`, `SENT`, `FAILED` |
| `plan_entry_type` | `ADDED_CLASS`, `HIDDEN_CLASS`, `CUSTOM_CLASS` |

---

## 3. MVP Flow Traces

### 3.1 Sign-in (and Sign-up / Verification)
1. **Register:** Read `email_domain_role` (resolve domain → base role) → write `app_user` (`password_hash`, `email_verified_at = NULL`) → write `role_assignment` (base role, `assigned_by = NULL`) → write `email_verification` (`purpose = 'EMAIL_VERIFY'`).
2. **Verify email:** Read `email_verification` → increment `attempts` or set `used_at` → update `app_user.email_verified_at`.
3. **Sign in:** Read `app_user` (verify password & `email_verified_at IS NOT NULL`) → read `role_assignment` (`is_active = true`) → read `lecturer` (check if linked by `user_id`) → write `session` (`token_hash`, `expires_at`, `absolute_expires_at`).
4. **Authenticate request / Sign out:** Read `session` (`token_hash`, `revoked_at IS NULL`, `expires_at > now()`) + `role_assignment` → update `session.last_used_at` (or set `revoked_at` on sign-out).

### 3.2 Plan Import
1. **Upload:** Read `session`, `role_assignment` (verify `ADMIN`) → write `plan_import` (`status = 'IN_PROGRESS'`, `file_bytes`, metadata).
2. **Parse & upsert structure:** Read/write `faculty`, `field_of_study`, `cohort`, `student_group` (match by `(cohort_id, code)` without deleting existing groups or `group_membership`), `subject` (generate `code` from name initials), `room`, `lecturer`.
3. **Materialize schedule:** Upsert `class_series` (by `source_key`) → upsert `class_occurrence` (update `source_*`; if occurrence was manually modified, set `has_conflict = true` instead of overwriting live values).
4. **Finalize:** Bump `cohort.plan_version` & `cohort.plan_hash` → update `plan_import` (`status = 'COMPLETED'`, counts, `report`, `completed_at`).

### 3.3 Group Choice
1. **Initial one-time choice:** Read `session`, `cohort`, `student_group` → write `group_membership` (student's selected dean, exercise, and lab groups).
2. **Later group swap request:** Read `session`, `group_membership` (verify student is in `from_group_id`) → write `group_change_request` (`status = 'PENDING'`).
3. **Starosta decision:** Read `session`, `role_assignment` (verify `STAROSTA` for target cohort/group) → read `group_change_request` → update `group_change_request` (`status = 'APPROVED'`, `decided_by`, `decided_at`) → delete old + insert new `group_membership` (atomic transaction) → write `notification` + `outbox_event` for the student.

### 3.4 Main Plan
1. **Sync check:** Read `session`, `group_membership`, `student_group`, `cohort` (`plan_version`, `plan_hash`) and compare against client's `If-None-Match` / local hash.
2. **Build effective plan:** Read `group_membership` → read `class_series` (matching user's groups or whole-cohort series where `student_group_id IS NULL`) joined with `subject`, `room`, `lecturer` → read `class_occurrence` → read `change_notice` (`status = 'ACTIVE'`) → read `plan_entry` (apply `ADDED_CLASS`, `HIDDEN_CLASS`, `CUSTOM_CLASS`).
3. **Return payload + hash header:** Client persists full plan + `plan_hash` locally for offline use.

### 3.5 Change Notice
1. **Authorize:** Read `session`, `role_assignment` (`LECTURER`), `lecturer` (`user_id`), `class_series` / `class_occurrence` (verify ownership).
2. **Apply change (single transaction):**
   - If superseding an older active notice on the same target, update old `change_notice.status = 'OVERRIDDEN'`.
   - Write `change_notice` (`status = 'ACTIVE'`).
   - Update affected `class_occurrence` row(s) (`room_id` / `date` / `start_time` / `end_time` / `status = 'CHANGED'` or `'CANCELLED'`, or insert extra `class_occurrence`).
   - Bump `cohort.plan_version` and `cohort.plan_hash`.
   - Resolve affected recipients from `group_membership` + `plan_entry` (`ADDED_CLASS`, excluding `HIDDEN_CLASS`).
   - Write `notification` rows + `outbox_event` rows (`status = 'PENDING'`).
3. **Deliver push:** Outbox worker reads `outbox_event` (`status = 'PENDING'`) + `push_token` → sends Expo Push → updates `outbox_event.status = 'SENT'` (or increments `attempts` / deletes dead `push_token`).

### 3.6 Room Proposal
1. **Propose (Starosta):** Read `session`, `role_assignment` (`STAROSTA`), `class_occurrence` / `class_series`, `room` → write `room_proposal` (`status = 'PENDING'`) → resolve lecturer's `app_user` via `lecturer.user_id` → write `notification` (`type = 'ROOM_PROPOSAL'`) + `outbox_event`.
2. **Reject (Lecturer):** Read `session`, `lecturer`, `room_proposal` → update `room_proposal` (`status = 'REJECTED'`, `decided_by`, `decided_at`) → write `notification` (`type = 'PROPOSAL_DECISION'`) + `outbox_event` to `proposed_by`.
3. **Accept (Lecturer, single transaction):** Update `room_proposal` (`status = 'ACCEPTED'`, `decided_by`, `decided_at`) → write `change_notice` (`kind = 'ROOM_CHANGE'`, `proposal_id`) → update `class_occurrence` + bump `cohort.plan_version` / `plan_hash` → write `notification` (`CHANGE` for affected students + `PROPOSAL_DECISION` for proposer) + `outbox_event` rows.

---

## 4. Old Confluence ERD Mapping (Polish → English)

| Old Confluence Table | New MVP Table | Status & Notes |
| --- | --- | --- |
| `wydzial` | `faculty` | Renamed |
| `kierunek` | `field_of_study` | Renamed; `degree` and `study_mode` as enums |
| `rocznik` | `cohort` | Renamed; uses `academic_year`, `semester`, `specialization`, `plan_hash`, `plan_version` |
| `grupa` | `student_group` | Renamed; `limit_miejsc` (capacity) dropped |
| `przedmiot` | `subject` | Renamed; `code` auto-generated from name initials |
| `budynek` | — | **Dropped** (maps and locations are out of MVP) |
| `sala` | `room` | Renamed; `budynek_id`, `pietro`, `pojemnosc`, `opis_dojscia` dropped |
| `uzytkownik` | `app_user` | Renamed; `motyw`, `kolorowanie`, `kopia_email`, `typ_konta` dropped (UI prefs on device; roles in `role_assignment`) |
| `czlonkostwo_grupy` | `group_membership` | Renamed |
| `przypisanie_roli` | `role_assignment` | Renamed; 4 MVP roles (`STUDENT`, `LECTURER`, `STAROSTA`, `ADMIN`); `ZASTEPCA_STAROSTY_ROKU` & `OSOBA_KOMUNIKATYWNA` dropped |
| `prowadzacy` | `lecturer` | Renamed; `display_name` holds parsed co-lecturer strings for MVP |
| `import_planu` | `plan_import` | Renamed; added `cohort_id`, `file_name`, `file_size`, `file_sha256`, `file_bytes` |
| `zajecia` | `class_series` | Renamed; added `delivery_mode`, `class_type_raw`, `recurrence_note`, `teams_link` |
| `termin` | `class_occurrence` | Renamed; `numer_lab` dropped; added `delivery_mode`, `has_conflict`, `teams_link` |
| `zmiana` | `change_notice` | Renamed; added `proposal_id`; `autor_id` is the deciding lecturer |
| `konflikt_importu` | — | **Dropped as separate table**; simplified to `source_*` + `has_conflict` on `class_occurrence` |
| `wpis_planu` | `plan_entry` | Renamed; `ODRABIANIE` (`MAKEUP`) dropped as out of MVP |
| `prosba_odrabiania` | — | **Dropped** (make-up class requests are out of MVP) |
| `powiadomienie` | `notification` | Renamed; `potwierdzono_at` (read confirmations) and `liczba_przypomnien` dropped |
| `subskrypcja_push` | `push_token` | Renamed; Web Push keys replaced with Expo Push token |
| `integracja_google` | — | **Dropped** (Google Calendar sync is out of MVP) |
| `wydarzenie_google` | — | **Dropped** (Google Calendar sync is out of MVP) |
| `komunikat` *(Oct 28 note)* | `group_message` | Renamed; included in MVP |
| *(new)* | `email_domain_role` | Added for domain-based base role assignment |
| *(new)* | `email_verification` | Added for OTP verification and password reset |
| *(new)* | `session` | Added for revocable server-side sessions |
| *(new)* | `group_change_request` | Added for post-onboarding group swaps approved by starosta |
| *(new)* | `room_proposal` | Added for starosta room proposals decided by lecturer |
| *(new)* | `outbox_event` | Added for transactional Expo Push delivery |
