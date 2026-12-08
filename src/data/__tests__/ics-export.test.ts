import { describe, expect, test } from '@jest/globals';

import { buildPlanIcs, PLAN_ICS_FILENAME, planOccurrences } from '@/data/ics-export';
import { SCHEDULE_DAYS, type ScheduleClassItem, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';

const KIND_LABELS = { lecture: 'WYK', exercise: 'ĆW', lab: 'LAB', project: 'PROJ', language: 'LEK' } as const;
const NOW = new Date(Date.UTC(2026, 11, 1, 10, 0, 0));

function ics(week: ScheduleDay[] = SCHEDULE_DAYS, base: ScheduleDay[] = SCHEDULE_DAYS): string {
  return buildPlanIcs({ week, base, calendar: WINTER_SEMESTER_2026, now: NOW, kindLabels: KIND_LABELS });
}

function patchClass(days: ScheduleDay[], classId: string, patch: Partial<ScheduleClassItem>): ScheduleDay[] {
  return days.map((day) => ({
    ...day,
    classes: day.classes.map((item) => (item.id === classId ? { ...item, ...patch } : item)),
  }));
}

function addClass(days: ScheduleDay[], dayId: string, item: ScheduleClassItem): ScheduleDay[] {
  return days.map((day) => (day.id === dayId ? { ...day, classes: [...day.classes, item] } : day));
}

const starts = (text: string) => text.match(/^DTSTART;TZID=Europe\/Warsaw:\d{8}T\d{6}$/gm) ?? [];
const hasStart = (text: string, stamp: string) => text.includes(`DTSTART;TZID=Europe/Warsaw:${stamp}`);
const hasDate = (text: string, date: string) => new RegExp(`DTSTART;TZID=Europe/Warsaw:${date}T`).test(text);

function unfold(text: string): string {
  return text.replace(/\r\n /g, '');
}

function eventAt(text: string, stamp: string): string {
  const events = unfold(text).split('BEGIN:VEVENT').slice(1);
  return events.find((event) => event.includes(`DTSTART;TZID=Europe/Warsaw:${stamp}`)) ?? '';
}

describe('calendar header and time zone', () => {
  test('the file is a calendar in the Europe/Warsaw zone with CRLF lines', () => {
    const text = ics();

    expect(PLAN_ICS_FILENAME).toBe('plan-zajec.ics');
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(text).toContain('BEGIN:VTIMEZONE\r\nTZID:Europe/Warsaw\r\n');
    expect(text).toContain('TZNAME:CET');
    expect(text).toContain('TZNAME:CEST');
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(/[^\r]\n/.test(text)).toBe(false);
  });

  test('times stay local before and after the clock change, with a UTC stamp', () => {
    const text = ics();

    expect(hasStart(text, '20261109T101500')).toBe(true);
    expect(hasStart(text, '20261005T083000')).toBe(true);
    expect(hasStart(text, '20261109T083000')).toBe(true);
    expect(text).toContain('DTSTAMP:20261201T100000Z');
  });
});

describe('week A and B', () => {
  test('a week A class meets every other week', () => {
    const text = ics();

    expect(hasStart(text, '20261113T101500')).toBe(true);
    expect(hasStart(text, '20261120T101500')).toBe(false);
    expect(hasStart(text, '20261127T101500')).toBe(true);
  });

  test('the same class in week B meets in the other weeks', () => {
    const weekB = patchClass(SCHEDULE_DAYS, 'fri-2', { recurrence: 'weekB' });
    const text = ics(weekB, weekB);

    expect(hasStart(text, '20261113T101500')).toBe(false);
    expect(hasStart(text, '20261120T101500')).toBe(true);
  });

  test('a weekly class meets every Monday outside the break', () => {
    const text = ics();

    expect(hasStart(text, '20261012T083000')).toBe(true);
    expect(hasStart(text, '20270111T083000')).toBe(true);
  });
});

describe('days off and semester bounds', () => {
  test('no class falls on a holiday or in the Christmas break', () => {
    const text = ics();

    expect(hasDate(text, '20261111')).toBe(false);
    expect(hasDate(text, '20261228')).toBe(false);
    expect(hasDate(text, '20270104')).toBe(false);
  });

  test('classes stay inside the semester', () => {
    const dates = starts(ics()).map((line) => line.slice(-15, -7)).sort();

    expect(dates[0] >= '20261001').toBe(true);
    expect(dates[dates.length - 1] <= '20270131').toBe(true);
  });
});

describe('changes in the shown week', () => {
  test('a cancelled class is left out only in its week', () => {
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-3', { cancelled: true }));

    expect(hasStart(text, '20261109T121500')).toBe(false);
    expect(hasStart(text, '20261116T121500')).toBe(true);
  });

  test('a new room applies only to its date', () => {
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-2', { room: 's. 3.12' }));

    expect(eventAt(text, '20261109T101500')).toContain('LOCATION:s. 3.12');
    expect(eventAt(text, '20261116T101500')).toContain('LOCATION:s. 2.14');
  });

  test('an extra class is only in its week', () => {
    const extra: ScheduleClassItem = {
      id: 'extra-1',
      startTime: '16:00',
      endTime: '17:30',
      kind: 'lab',
      title: 'Bazy danych',
      room: 's. 2.14',
      lecturer: 'dr Anna Nowak',
      changeKind: 'extra',
    };
    const text = ics(addClass(SCHEDULE_DAYS, 'thu-12', extra));

    expect(hasStart(text, '20261112T160000')).toBe(true);
    expect(hasStart(text, '20261119T160000')).toBe(false);
  });

  test('a class moved onto the holiday is not in the file', () => {
    const moved: ScheduleClassItem = { ...SCHEDULE_DAYS[0].classes[0], id: 'mon-1', startTime: '16:00', endTime: '17:30' };
    const week = addClass(
      SCHEDULE_DAYS.map((day) => (day.id === 'mon-9' ? { ...day, classes: day.classes.filter((item) => item.id !== 'mon-1') } : day)),
      'wed-11',
      moved,
    );
    const text = ics(week);

    expect(hasDate(text, '20261111')).toBe(false);
    expect(hasStart(text, '20261109T083000')).toBe(false);
    expect(hasStart(text, '20261116T083000')).toBe(true);
  });
});

describe('format', () => {
  test('text values are escaped', () => {
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-2', { title: 'Bazy, danych' }));
    expect(eventAt(text, '20261109T101500')).toContain('SUMMARY:Bazy\\, danych (LAB)');
  });

  test('long lines are folded at 75 bytes without cutting a Polish letter', () => {
    const lecturer = 'prof. dr hab. inż. Zażółć Gęślą-Jaźń z Katedry Systemów Informatycznych i Sieci';
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-2', { lecturer }));
    const encoder = new TextEncoder();

    expect(text.split('\r\n').every((line) => encoder.encode(line).length <= 75)).toBe(true);
    expect(eventAt(text, '20261109T101500')).toContain(`DESCRIPTION:Prowadzący: ${lecturer}`);
  });

  test('every event has a unique id and one event per class meeting', () => {
    const text = ics();
    const uids = text.match(/^UID:.*$/gm) ?? [];
    const occurrences = planOccurrences({ week: SCHEDULE_DAYS, base: SCHEDULE_DAYS, calendar: WINTER_SEMESTER_2026 });

    expect(new Set(uids).size).toBe(uids.length);
    expect((text.match(/^BEGIN:VEVENT$/gm) ?? []).length).toBe(occurrences.length);
    expect(uids).toContain('UID:mon-2-20261109@thegoodplanner');
  });

  test('a class without a lecturer has no empty "Prowadzący" line', () => {
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-2', { lecturer: '' }));
    expect(eventAt(text, '20261109T101500')).not.toContain('Prowadzący');

    const remote = ics(
      patchClass(SCHEDULE_DAYS, 'mon-4', { lecturer: '', teamsUrl: 'https://teams.microsoft.com/l/meetup-join/abc' }),
    );
    expect(eventAt(remote, '20261109T140000')).toContain('DESCRIPTION:Teams: https://teams.microsoft.com/l/meetup-join/abc');
  });

  test('a remote class lists its Teams link', () => {
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-4', { teamsUrl: 'https://teams.microsoft.com/l/meetup-join/abc' }));
    expect(eventAt(text, '20261109T140000')).toContain('Teams: https://teams.microsoft.com/l/meetup-join/abc');
  });

  test('a Teams link saved for a class reaches every meeting of the class', () => {
    const text = ics(patchClass(SCHEDULE_DAYS, 'mon-4', { teamsUrl: 'https://teams.microsoft.com/l/meetup-join/abc' }));

    expect(eventAt(text, '20261116T140000')).toContain('Teams: https://teams.microsoft.com/l/meetup-join/abc');
    expect(eventAt(text, '20270125T140000')).toContain('Teams: https://teams.microsoft.com/l/meetup-join/abc');
  });

  test('a removed Teams link is gone from every meeting', () => {
    const base = patchClass(SCHEDULE_DAYS, 'mon-4', { teamsUrl: 'https://teams.microsoft.com/l/meetup-join/old' });
    const text = buildPlanIcs({
      week: patchClass(base, 'mon-4', { teamsUrl: '' }),
      base,
      calendar: WINTER_SEMESTER_2026,
      now: NOW,
      kindLabels: KIND_LABELS,
    });

    expect(text).not.toContain('meetup-join/old');
  });
});

describe('changes for the whole series', () => {
  function seriesIcs(series: ScheduleDay[]): string {
    return buildPlanIcs({
      week: SCHEDULE_DAYS,
      base: SCHEDULE_DAYS,
      series: { from: '2026-11-09', days: series },
      calendar: WINTER_SEMESTER_2026,
      now: NOW,
      kindLabels: KIND_LABELS,
    });
  }

  test('a new room for the series applies from the live week on', () => {
    const text = seriesIcs(patchClass(SCHEDULE_DAYS, 'mon-2', { room: 's. 3.12' }));

    expect(eventAt(text, '20261123T101500')).toContain('LOCATION:s. 3.12');
    expect(eventAt(text, '20261102T101500')).toContain('LOCATION:s. 2.14');
  });

  test('a cancelled series leaves the later weeks only', () => {
    const text = seriesIcs(patchClass(SCHEDULE_DAYS, 'mon-3', { cancelled: true }));

    expect(hasStart(text, '20261123T121500')).toBe(false);
    expect(hasStart(text, '20261102T121500')).toBe(true);
  });
});
