-- Up Migration

CREATE TYPE semester_kind AS ENUM ('WINTER', 'SUMMER');

-- Semester calendar configuration (start/end dates and Week A anchor)
-- stored in the database because PK XLSX files do not contain them.
CREATE TABLE semester_calendar (
  id            uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year text          NOT NULL,
  semester_kind semester_kind NOT NULL,
  start_date    date          NOT NULL,
  end_date      date          NOT NULL,
  week_a_start  date          NOT NULL,
  created_at    timestamptz   NOT NULL DEFAULT now(),
  UNIQUE (academic_year, semester_kind),
  CHECK (end_date >= start_date),
  CHECK (EXTRACT(ISODOW FROM week_a_start) = 1)
);

-- Individual days off (holidays, rector's days, breaks) within a semester.
CREATE TABLE semester_day_off (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  semester_calendar_id uuid        NOT NULL REFERENCES semester_calendar (id) ON DELETE CASCADE,
  date                 date        NOT NULL,
  label                text        NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (semester_calendar_id, date)
);

CREATE INDEX semester_day_off_calendar_date_idx
  ON semester_day_off (semester_calendar_id, date);

-- Seed Winter 2026/27 semester configuration and days off.
WITH cal AS (
  INSERT INTO semester_calendar (academic_year, semester_kind, start_date, end_date, week_a_start)
  VALUES ('2026/2027', 'WINTER', '2026-10-01', '2027-01-31', '2026-11-09')
  RETURNING id
),
christmas_break AS (
  SELECT generate_series('2026-12-23'::date, '2027-01-06'::date, '1 day'::interval)::date AS d
)
INSERT INTO semester_day_off (semester_calendar_id, date, label)
SELECT cal.id, '2026-11-11'::date, 'Święto Niepodległości'
FROM cal
UNION ALL
SELECT cal.id, christmas_break.d, 'Przerwa świąteczna'
FROM cal, christmas_break;

-- Down Migration

DROP INDEX IF EXISTS semester_day_off_calendar_date_idx;
DROP TABLE IF EXISTS semester_day_off;
DROP TABLE IF EXISTS semester_calendar;
DROP TYPE IF EXISTS semester_kind;
