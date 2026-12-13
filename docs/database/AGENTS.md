# MVP Database Model (`SCRUM-47`)

> **Target DB:** PostgreSQL 17 (`uuid` primary keys via `gen_random_uuid()`, `timestamptz` timestamps, native `CREATE TYPE ... AS ENUM`).
> **Physical schema (`backend/migrations/0001`–`0010`):** **27 tables, 17 enums** (synced with `0001_init.sql`–`0010_starosta_assignment_scope.sql`). Always verify new changes against `backend/migrations/*.sql`.
> **ERD Source (conceptual `SCRUM-47` baseline, 24 tables / 18 enums):** [schema-erd.dbml](./schema-erd.dbml) · **Vector:** [schema-erd.svg](./schema-erd.svg)

## Context & References
- **Jira ticket:** `SCRUM-47` — `https://projektbiznesowy.atlassian.net/jira/browse/SCRUM-47`
- **Confluence — Encje bazy:** `https://projektbiznesowy.atlassian.net/wiki/spaces/PB/pages/25755665/Encje+bazy+danych`
- **MVP Scope:** [prd.md](../product/prd.md) · [srs.md](../product/srs.md) · [docs/architecture.md](../architecture.md)

![MVP Entity Relationship Diagram](./schema-erd.svg)

---

## 1. Data Dictionary (Physical Schema: 27 Tables)

### 1.0 Infrastructure (`0001_init.sql`)

#### `app_meta`
Key-value metadata table seeded for health/environment verification.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `key` | `text` | PK | |
| `value` | `text` | `NOT NULL` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

### 1.1 University (`0005_university_schedule.sql`)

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

- **Unique constraints:** `(field_of_study_id, academic_year, semester, specialization)` with `NULLS NOT DISTINCT`
- **Check constraints:** `semester >= 1`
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

- **Unique constraints:** `(cohort_id, code)`, `(id, cohort_id)`, `(id, cohort_id, kind)` (composite FK targets)
- **Check & composite FK:** `parent_group_id <> id`; FK `(parent_group_id, cohort_id)` → `student_group(id, cohort_id)` `ON DELETE RESTRICT`
- **Indexes:** PK on `(id)`, unique indexes above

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

### 1.2 Accounts (`0002`–`0004`, `0007`, `0010`)

#### `app_user`
Represents a registered user account with credentials, domain-derived base role, and email verification status.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `email` | `text` | `NOT NULL`, `CHECK (email = lower(email) AND email = btrim(email) AND email <> '')` | PK domain email; unique on `lower(email)` |
| `password_hash` | `text` | `NOT NULL` | `$argon2id$` hash only |
| `base_role` | `text` | `NOT NULL`, `CHECK (base_role IN ('student', 'lecturer'))` | Derived from `email_domain_role` |
| `email_verified_at` | `timestamptz` | `NULL` | Renamed from `verified_at` in `0004`; required before first session |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Indexes:** PK on `(id)`, unique index `app_user_email_lower_key` on `(lower(email))`

#### `email_domain_role`
Maps a PK email domain to the base role automatically assigned during registration.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `domain` | `text` | `UNIQUE`, `NOT NULL`, lowercase/trimmed non-empty `CHECK` | Seeded: `student.pk.edu.pl`, `doktorant.pk.edu.pl`, `pk.edu.pl` |
| `role` | `text` | `NOT NULL`, `CHECK (role IN ('student', 'lecturer'))` | `text` + `CHECK` (not a PG enum) |

- **Unique constraints:** `(domain)`
- **Indexes:** PK on `(id)`, unique index on `(domain)`

#### `email_verification`
Stores HMAC-SHA-256 hashed one-time codes for email verification and password reset with attempt limits.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id` `ON DELETE CASCADE`, `NOT NULL` | |
| `purpose` | `text` | `NOT NULL`, `CHECK (purpose IN ('email_verify', 'password_reset'))` | `text` + `CHECK` (not a PG enum) |
| `code_hash` | `bytea` | `NOT NULL`, `CHECK (octet_length(code_hash) = 32)` | 32-byte HMAC-SHA-256 digest |
| `attempts` | `smallint` | `NOT NULL`, `DEFAULT 0`, `CHECK (attempts >= 0)` | |
| `max_attempts` | `smallint` | `NOT NULL`, `DEFAULT 5`, `CHECK (max_attempts > 0)` | `CHECK (attempts <= max_attempts)` |
| `expires_at` | `timestamptz` | `NOT NULL`, `CHECK (expires_at > created_at)` | |
| `used_at` | `timestamptz` | `NULL` | Set when consumed |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Indexes:** PK on `(id)`, index `email_verification_user_idx` on `(user_id, purpose, used_at)`, partial unique index `email_verification_live_idx` on `(user_id, purpose) WHERE used_at IS NULL` (`0007`)

#### `session`
Stores server-side opaque session token hashes (sliding 30-day expiry in `expires_at`; 90-day cap enforced in `pg-session-store.ts` from `created_at`).

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `token_hash` | `bytea` | `UNIQUE`, `NOT NULL`, `CHECK (octet_length(token_hash) = 32)` | 32-byte SHA-256 hash of opaque bearer token |
| `user_id` | `uuid` | FK → `app_user.id` `ON DELETE CASCADE`, `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | Used for 90-day hard cap |
| `last_used_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `expires_at` | `timestamptz` | `NOT NULL`, `CHECK (expires_at > created_at)` | Sliding 30-day expiry |
| `revoked_at` | `timestamptz` | `NULL` | Set on sign-out or admin revocation |

- **Unique constraints:** `(token_hash)`
- **Indexes:** PK on `(id)`, unique index on `(token_hash)`, partial index `session_user_idx` on `(user_id) WHERE revoked_at IS NULL`

#### `role_assignment`
Tracks active and historical elevated role assignments (`starosta`, `admin`). Migration `0010` replaced text `scope` with FK `student_group_id` and added revocation audit columns.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id` `ON DELETE CASCADE`, `NOT NULL` | |
| `role` | `text` | `NOT NULL`, `CHECK (role IN ('starosta', 'admin'))` | `text` + `CHECK` (not a PG enum) |
| `student_group_id` | `uuid` | FK → `student_group.id` `ON DELETE RESTRICT`, `NULL` | Required for `starosta`, `NULL` for `admin` |
| `assigned_by` | `uuid` | FK → `app_user.id` `ON DELETE RESTRICT`, `NULL` | `NULL` for seeded admin/demo |
| `active` | `boolean` | `NOT NULL`, `DEFAULT true` | Revoked instead of deleted |
| `revoked_by` | `uuid` | FK → `app_user.id` `ON DELETE RESTRICT`, `NULL` | Set together with `revoked_at` when `active = false` |
| `revoked_at` | `timestamptz` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Check constraints:**
  - `role_assignment_group_chk`: `(role = 'starosta') = (student_group_id IS NOT NULL)`
  - `role_assignment_revoked_chk`: `(active AND revoked_by IS NULL AND revoked_at IS NULL) OR (NOT active AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL)`
- **Indexes:** PK on `(id)`, `role_assignment_user_idx` on `(user_id) WHERE active`, partial unique indexes `role_assignment_active_admin_key (user_id)`, `role_assignment_active_starosta_user_key (user_id)`, `role_assignment_active_starosta_group_key (student_group_id)`

---

### 1.3 Groups (`0006_groups.sql`)

#### `group_membership`
Links a student user to their student groups with composite FK enforcing one membership per group kind per cohort.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id` `ON DELETE CASCADE`, `NOT NULL` | |
| `student_group_id` | `uuid` | `NOT NULL` | Part of composite FK → `student_group(id, cohort_id, kind)` |
| `cohort_id` | `uuid` | `NOT NULL` | |
| `group_kind` | `group_kind` | `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(user_id, cohort_id, group_kind)`
- **Indexes:** PK on `(id)`, `group_membership_user_idx (user_id)`, `group_membership_group_idx (student_group_id)`

#### `group_change_request`
Records a student's request to swap from one group to another (same kind, same cohort) for starosta approval.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | FK → `app_user.id` `ON DELETE CASCADE`, `NOT NULL` | Requesting student |
| `cohort_id` | `uuid` | `NOT NULL` | Shared cohort enforced via composite FKs |
| `group_kind` | `group_kind` | `NOT NULL` | Shared kind enforced via composite FKs |
| `from_group_id` | `uuid` | `NOT NULL` | Composite FK `(from_group_id, cohort_id, group_kind)` → `student_group` |
| `to_group_id` | `uuid` | `NOT NULL` | Composite FK `(to_group_id, cohort_id, group_kind)` → `student_group` |
| `status` | `request_status` | `NOT NULL`, `DEFAULT 'PENDING'` | `PENDING`, `APPROVED`, `REJECTED` |
| `decided_by` | `uuid` | FK → `app_user.id` `ON DELETE SET NULL`, `NULL` | Deciding starosta |
| `decided_at` | `timestamptz` | `NULL` | |
| `reason` | `text` | `NULL` | Optional student comment |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Check constraints:** `from_group_id <> to_group_id`
- **Indexes:** PK on `(id)`, `group_change_request_user_idx (user_id)`

---

### 1.4 Schedule & Semester Calendar (`0005`, `0009`)

#### `plan_import`
Logs each XLSX/PDF timetable upload with file metadata, optional raw bytes, processing status, summary counts, and a per-row report.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `cohort_id` | `uuid` | FK → `cohort.id` `ON DELETE RESTRICT`, `NOT NULL` | Target cohort |
| `uploaded_by` | `uuid` | FK → `app_user.id` `ON DELETE RESTRICT`, `NOT NULL` | Admin user |
| `status` | `import_status` | `NOT NULL`, `DEFAULT 'IN_PROGRESS'` | `IN_PROGRESS`, `COMPLETED`, `ERROR` |
| `file_name` | `text` | `NOT NULL` | |
| `file_size` | `integer` | `NOT NULL`, `CHECK (file_size > 0)` | Bytes |
| `file_sha256` | `text` | `NOT NULL` | |
| `file_bytes` | `bytea` | `NULL` | Optional blob for ephemeral hosts |
| `new_count` | `integer` | `NOT NULL`, `DEFAULT 0` | |
| `changed_count` | `integer` | `NOT NULL`, `DEFAULT 0` | |
| `conflict_count` | `integer` | `NOT NULL`, `DEFAULT 0` | |
| `report` | `jsonb` | `NULL` | Per-row error/warning summary |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |
| `completed_at` | `timestamptz` | `NULL` | |

- **Unique constraints:** `(id, cohort_id)` (composite FK target for `class_series`)
- **Indexes:** PK on `(id)`

#### `class_series`
Represents a recurring class series from the imported plan with cohort-scoped composite FKs, recurrence rule, and optional Teams link.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `plan_import_id` | `uuid` | `NOT NULL` | Composite FK `(plan_import_id, cohort_id)` → `plan_import` |
| `cohort_id` | `uuid` | FK → `cohort.id` `ON DELETE RESTRICT`, `NOT NULL` | |
| `subject_id` | `uuid` | FK → `subject.id` `ON DELETE RESTRICT`, `NOT NULL` | |
| `student_group_id` | `uuid` | `NULL` | Composite FK `(student_group_id, cohort_id)` → `student_group`; `NULL` for whole-cohort lectures |
| `lecturer_id` | `uuid` | FK → `lecturer.id` `ON DELETE SET NULL`, `NULL` | |
| `room_id` | `uuid` | FK → `room.id` `ON DELETE SET NULL`, `NULL` | `NULL` for online classes |
| `class_type` | `class_type` | `NOT NULL` | Normalized enum |
| `class_type_raw` | `text` | `NULL` | Original code (`W`, `L`, `W+L`, `WF`…) |
| `weekday` | `smallint` | `NOT NULL`, `CHECK (weekday BETWEEN 1 AND 7)` | `1` (Mon) … `7` (Sun) |
| `start_time` | `time` | `NOT NULL` | |
| `end_time` | `time` | `NOT NULL`, `CHECK (end_time > start_time)` | |
| `delivery_mode` | `delivery_mode` | `NOT NULL` | `IN_PERSON`, `ONLINE` |
| `recurrence` | `recurrence` | `NOT NULL` | `WEEKLY`, `WEEK_A`, `WEEK_B`, `SELECTED_DATES` |
| `recurrence_note` | `text` | `NULL` | Raw exceptions (`bez 06.10`, `I połowa`, date lists) |
| `source_key` | `text` | `NULL` | Stable matching key across re-imports |
| `teams_link` | `text` | `NULL` | Optional Teams URL |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Indexes:** PK on `(id)`, partial unique index `class_series_source_key_idx` on `(cohort_id, source_key) WHERE source_key IS NOT NULL`, index on `(subject_id, class_type)`, index on `(student_group_id)`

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
- **Check constraints:** `end_time > start_time`
- **Indexes:** PK on `(id)`, index on `(date, room_id)`, index on `(class_series_id, date)`

#### `semester_calendar` (`0009_semester_calendar.sql`)
Stores semester date boundaries and Week A anchor (Monday) because PK timetable files omit them.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `academic_year` | `text` | `NOT NULL` | e.g. `2026/2027` |
| `semester_kind` | `semester_kind` | `NOT NULL` | `WINTER`, `SUMMER` |
| `start_date` | `date` | `NOT NULL` | |
| `end_date` | `date` | `NOT NULL`, `CHECK (end_date >= start_date)` | |
| `week_a_start` | `date` | `NOT NULL`, `CHECK (EXTRACT(ISODOW FROM week_a_start) = 1)` | Monday anchor |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(academic_year, semester_kind)`

#### `semester_day_off` (`0009_semester_calendar.sql`)
Individual holidays, rector's days, and breaks within a semester calendar.

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | |
| `semester_calendar_id` | `uuid` | FK → `semester_calendar.id` `ON DELETE CASCADE`, `NOT NULL` | |
| `date` | `date` | `NOT NULL` | |
| `label` | `text` | `NOT NULL` | Polish holiday/break label |
| `created_at` | `timestamptz` | `NOT NULL`, `DEFAULT now()` | |

- **Unique constraints:** `(semester_calendar_id, date)`
- **Indexes:** PK on `(id)`, `semester_day_off_calendar_date_idx (semester_calendar_id, date)`

---

## Additional Schema Reference

To keep this file below the 24 KB per-file agent context cap, the remaining sections live in [`schema-details.md`](./schema-details.md):

- `1.5 Changes & Notifications` (`change_notice`, `room_proposal`, `notification`, `push_token`, `outbox_event`, `group_message`)
- `1.6 Personalization` (`plan_entry`)
- `2. Enums (17 PostgreSQL Enum Types)`
- `3. MVP Flow Traces`
- `4. Old Confluence ERD Mapping (Polish → English)`

> **When to read [`schema-details.md`](./schema-details.md):** open it whenever you work with change notices, room proposals, notifications/outbox, personalization, PostgreSQL enums, cross-table flow traces, or legacy Polish Confluence ERD names.
