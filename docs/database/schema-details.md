# MVP Database Model — Details (`SCRUM-47`)

Companion reference split from [`docs/database/AGENTS.md`](./AGENTS.md) so both files stay comfortably below the 24 KB per-file agent context cap.

> **Core tables (`1.1 University`–`1.4 Schedule`), references, and ERD:** [`docs/database/AGENTS.md`](./AGENTS.md)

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

- **Check constraints:** scope/target match (`OCCURRENCE` ↔ `class_occurrence_id`, `SERIES` ↔ `class_series_id`); time range `new_end_time > new_start_time` when times set
- **Trigger (`0008`):** `change_notice_status_transition_trg` enforces `ACTIVE -> OVERRIDDEN | WITHDRAWN` only
- **Indexes:** PK on `(id)`, partial indexes on `(class_occurrence_id)`, `(class_series_id)`, index on `(status)`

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

- **Check constraints:** `num_nonnulls(change_notice_id, room_proposal_id, group_message_id) <= 1`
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

## 2. Enums (17 PostgreSQL Enum Types)

> Note: `app_user.base_role`, `email_domain_role.role`, `role_assignment.role`, and `email_verification.purpose` are implemented as `text` + `CHECK` constraints in `0002`/`0004`, not native PostgreSQL enums.

| Enum | Values |
| --- | --- |
| `study_degree` | `FIRST`, `SECOND` |
| `study_mode` | `FULL_TIME`, `PART_TIME` |
| `group_kind` | `DEAN`, `EXERCISE`, `LAB`, `LANGUAGE`, `ELECTIVE`, `OTHER` |
| `class_type` | `LECTURE`, `EXERCISE`, `LAB`, `PROJECT`, `SEMINAR`, `LANGUAGE`, `PE`, `LECTURE_LAB`, `LECTURE_EXERCISE` |
| `delivery_mode` | `IN_PERSON`, `ONLINE` |
| `recurrence` | `WEEKLY`, `WEEK_A`, `WEEK_B`, `SELECTED_DATES` |
| `occurrence_status` | `SCHEDULED`, `CHANGED`, `CANCELLED` |
| `import_status` | `IN_PROGRESS`, `COMPLETED`, `ERROR` |
| `request_status` | `PENDING`, `APPROVED`, `REJECTED` |
| `plan_entry_type` | `ADDED_CLASS`, `HIDDEN_CLASS`, `CUSTOM_CLASS` |
| `change_kind` | `CANCELLATION`, `ROOM_CHANGE`, `TIME_CHANGE`, `EXTRA_CLASS` |
| `change_scope` | `OCCURRENCE`, `SERIES` |
| `change_status` | `ACTIVE`, `OVERRIDDEN`, `WITHDRAWN` |
| `proposal_status` | `PENDING`, `ACCEPTED`, `REJECTED` |
| `notification_type` | `CHANGE`, `REMINDER`, `ROLE`, `ROOM_PROPOSAL`, `PROPOSAL_DECISION`, `GROUP_MESSAGE` |
| `outbox_status` | `PENDING`, `SENT`, `FAILED` |
| `semester_kind` | `WINTER`, `SUMMER` (`0009_semester_calendar.sql`) |

---

## 3. MVP Flow Traces

### 3.1 Sign-in (and Sign-up / Verification)
1. **Register:** Read `email_domain_role` (resolve domain → `base_role`) → write `app_user` (`password_hash`, `base_role`, `email_verified_at = NULL`) → write `email_verification` (`purpose = 'email_verify'`, 32-byte HMAC-SHA-256 `code_hash`).
2. **Verify email:** Read `email_verification` → increment `attempts` or set `used_at` → update `app_user.email_verified_at`.
3. **Sign in:** Read `app_user` (verify `$argon2id$` password & `email_verified_at IS NOT NULL`) → read `role_assignment` (`active = true`) → compute effective role (`admin` > `starosta` > `base_role`) → write `session` (32-byte SHA-256 `token_hash`, 30-day sliding `expires_at`; 90-day cap enforced from `created_at`).
4. **Authenticate request / Sign out:** Read `session` (`token_hash`, `revoked_at IS NULL`, `expires_at > now()`, within 90 days of `created_at`) + `app_user` + `role_assignment` (`active = true`) → update `session.last_used_at` (or set `revoked_at` on sign-out).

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
