# MVP Database Model (`SCRUM-47`)

> **Target DB:** PostgreSQL 17 (`uuid` primary keys via `gen_random_uuid()`, `timestamptz` timestamps, native `CREATE TYPE ... AS ENUM`).
> **Note on physical migrations:** This dictionary and [`schema-details.md`](./schema-details.md) capture the `SCRUM-47` baseline (24 tables, 18 enums). Implemented SQL migrations in `backend/migrations/` (`0001`–`0010`) also add `semester_calendar` and `semester_day_off` (`0009_semester_calendar.sql`, 26 tables / 19 enums total) and refine some columns (e.g. `app_user.base_role`, `role_assignment.active`/`revoked_by`/`revoked_at`, `session` without `absolute_expires_at`, `group_membership` composite keys, `email_verification.purpose` text). Always check `backend/migrations/*.sql` before writing queries.
> **ERD Source:** [schema-erd.dbml](./schema-erd.dbml) · **Vector:** [schema-erd.svg](./schema-erd.svg)

## Context & References
- **Jira ticket:** `SCRUM-47` — `https://projektbiznesowy.atlassian.net/jira/browse/SCRUM-47`
- **Confluence — Encje bazy:** `https://projektbiznesowy.atlassian.net/wiki/spaces/PB/pages/25755665/Encje+bazy+danych`
- **MVP Scope:** [prd.md](../product/prd.md) · [srs.md](../product/srs.md) · [docs/architecture.md](../architecture.md)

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


---

## Additional Schema Reference

To keep this file below the 24 KB per-file agent context cap, the remaining sections live in [`schema-details.md`](./schema-details.md):

- `1.5 Changes & Notifications` (`change_notice`, `room_proposal`, `notification`, `push_token`, `outbox_event`, `group_message`)
- `1.6 Personalization` (`plan_entry`)
- `2. Enums (18 Types)`
- `3. MVP Flow Traces`
- `4. Old Confluence ERD Mapping (Polish → English)`

> **When to read [`schema-details.md`](./schema-details.md):** open it whenever you work with change notices, room proposals, notifications/outbox, personalization, PostgreSQL enums, cross-table flow traces, or legacy Polish Confluence ERD names.
