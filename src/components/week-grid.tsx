import { useState } from 'react';
import { PixelRatio, StyleSheet, Text, View } from 'react-native';

import { ClassKindColors, ClassKindLabels, type ClassKindAll, font } from '@/constants/theme';
import type { ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { toMinutes } from '@/data/schedule-changes';
import { dayOffLabel } from '@/data/semester';
import { dayLanes, gridHours, type LaneSlot } from '@/data/week-lanes';
import { laneBox, signLabel, TILE, tileContent, tileWidth } from '@/data/week-tile';
import { useTheme } from '@/hooks/use-theme';

/**
 * Week grid from the prototype screen "Student · Plan (tydzień)" (StudentTydzien). 1 minute = 1 dp.
 * The prototype's 8:00–16:00 grows to the hours of the shown week (plan files run from 7:30 to 21:15).
 */
const LEGEND: ClassKindAll[] = ['lecture', 'exercise', 'lab', 'project', 'language'];
const HOURS_WIDTH = 32;
const COLUMN_GAP = 4;

/** Tiles show bare rooms ("2.14", "A-1"), as in the prototype. */
function tileRoom(room: string): string {
  return room.replace(/^(s\.|aula)\s*/i, '');
}

interface WeekGridProps {
  days: ScheduleDay[];
  /** The day with today's date, when it is in the shown week. */
  todayId?: string;
}

export function WeekGrid({ days, todayId }: WeekGridProps) {
  const theme = useTheme();
  const lanesByDay = Object.fromEntries(days.map((day) => [day.id, dayLanes(day.classes)]));
  const { first, last } = gridHours(days, WINTER_SEMESTER_2026);
  const dayStart = first * 60;
  const gridHeight = (last - first) * 60;
  const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  // Tiles pick what fits by the column width, known after the first layout.
  const [rowWidth, setRowWidth] = useState<number | null>(null);
  const columnWidth = rowWidth ? (rowWidth - HOURS_WIDTH - COLUMN_GAP * days.length) / days.length : null;
  const fontScale = PixelRatio.getFontScale();

  return (
    <View style={styles.wrapper}>
      <View style={styles.headRow}>
        {days.map((day) => (
          <View key={day.id} style={styles.headCell}>
            <Text style={[styles.headShort, { color: theme.textSecondary }]}>{day.shortLabel}</Text>
            <Text style={[styles.headNumber, { color: day.id === todayId ? theme.primaryInk : theme.text }]}>
              {day.dayNumber}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.gridRow} onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
        <View style={[styles.hours, { height: gridHeight }]}>
          {hours.map((hour) => (
            <Text
              key={hour}
              numberOfLines={1}
              style={[
                styles.hourText,
                { color: theme.textSecondary, top: (hour - first) * 60 - (hour === first ? 0 : 6) },
              ]}>
              {hour}:00
            </Text>
          ))}
        </View>

        {days.map((day) => {
          const holiday = day.date ? dayOffLabel(WINTER_SEMESTER_2026, day.date) : null;
          if (holiday) {
            return (
              <View
                key={day.id}
                accessibilityLabel={`${day.shortLabel} ${day.dayNumber}: ${holiday}`}
                style={[styles.column, styles.holiday, { height: gridHeight, backgroundColor: theme.backgroundElement }]}>
                <Text style={[styles.holidayText, { width: gridHeight - 24, color: theme.textSecondary }]}>
                  {holiday}
                </Text>
              </View>
            );
          }
          return (
            <View key={day.id} style={[styles.column, { height: gridHeight, backgroundColor: theme.weekColumn }]}>
              {day.classes.map((item) => {
                const slot: LaneSlot = lanesByDay[day.id]?.[item.id] ?? { lane: 0, lanes: 1 };
                const kind = ClassKindColors[item.kind];
                const fg = theme[kind.text];
                const start = toMinutes(item.startTime);
                const end = toMinutes(item.endTime);
                const border =
                  item.changeKind === 'extra'
                    ? { borderWidth: 2, borderStyle: 'dashed' as const, borderColor: fg }
                    : item.changeKind === 'room' || item.changeKind === 'time'
                      ? { borderWidth: 2, borderColor: theme.warning }
                      : { borderWidth: 1, borderColor: 'transparent' };
                const content = tileContent({
                  minutes: end - start,
                  width: columnWidth ? tileWidth(columnWidth, slot) : Infinity,
                  border: border.borderWidth,
                  change: item.changeKind,
                  fontScale,
                });

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.tile,
                      slot.lanes > 1 && laneStyle(slot),
                      border,
                      { top: start - dayStart + 1, height: end - start - 2, backgroundColor: theme[kind.bg] },
                    ]}>
                    {content.kind ? (
                      <Text numberOfLines={1} ellipsizeMode="clip" style={[styles.tileKind, { color: fg }]}>
                        {ClassKindLabels[item.kind]}
                      </Text>
                    ) : null}
                    <Text
                      numberOfLines={content.titleLines}
                      style={[styles.tileTitle, { color: fg }, item.cancelled && styles.cancelled]}>
                      {item.title}
                    </Text>
                    {content.room ? (
                      <Text numberOfLines={1} style={[styles.tileRoom, { color: fg }]}>
                        {tileRoom(item.room)}
                      </Text>
                    ) : null}
                    {item.changeKind && content.sign ? (
                      // The sign row takes some of the side padding back (the text alone stays within its parent).
                      <View
                        style={[
                          styles.tileSignRow,
                          { marginHorizontal: TILE.signPadding - (slot.lanes > 1 ? TILE.lanePadding : TILE.padding) },
                        ]}>
                        <Text
                          accessibilityLabel={signLabel(item.changeKind)}
                          numberOfLines={content.sign.split('\n').length}
                          ellipsizeMode="clip"
                          style={[styles.tileSign, { color: fg }]}>
                          {content.sign}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>

      <View style={styles.legend}>
        {LEGEND.map((kind) => (
          <Text
            key={kind}
            style={[
              styles.legendChip,
              { backgroundColor: theme[ClassKindColors[kind].bg], color: theme[ClassKindColors[kind].text] },
            ]}>
            {ClassKindLabels[kind]}
          </Text>
        ))}
        <Text style={[styles.legendNote, { color: theme.textSecondary }]}>
          przerywana ramka = zajęcia dodatkowe
        </Text>
      </View>
    </View>
  );
}

/** Narrow tile for classes that overlap, placed in its lane (see `dayLanes`), with less side padding to fit the text. */
function laneStyle(slot: LaneSlot) {
  return { ...laneBox(slot), paddingHorizontal: TILE.lanePadding };
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: -4,
  },
  headRow: {
    flexDirection: 'row',
    paddingLeft: 36,
    gap: 4,
    marginBottom: 6,
  },
  headCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 1,
  },
  headShort: {
    fontSize: 11,
    ...font(600),
  },
  headNumber: {
    fontSize: 15,
    ...font(800),
  },
  gridRow: {
    flexDirection: 'row',
    gap: COLUMN_GAP,
  },
  hours: {
    width: HOURS_WIDTH,
  },
  hourText: {
    position: 'absolute',
    left: 0,
    fontSize: 10,
    ...font(600),
  },
  column: {
    flex: 1,
    minWidth: 0,
    borderRadius: 10,
  },
  holiday: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Vertical label as in the prototype (writing-mode: vertical-rl). */
  holidayText: {
    fontSize: 12,
    textAlign: 'center',
    transform: [{ rotate: '90deg' }],
    ...font(700),
  },
  tile: {
    position: 'absolute',
    left: TILE.inset,
    right: TILE.inset,
    borderRadius: 8,
    padding: TILE.padding,
    gap: 2,
    overflow: 'hidden',
  },
  tileKind: {
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0.36,
    ...font(800),
  },
  tileTitle: {
    fontSize: 11,
    lineHeight: 13.2,
    ...font(700),
  },
  tileRoom: {
    fontSize: 10,
    lineHeight: 12,
    ...font(400),
  },
  tileSignRow: {
    marginTop: 'auto',
  },
  tileSign: {
    fontSize: 9,
    lineHeight: 11,
    ...font(800),
  },
  cancelled: {
    textDecorationLine: 'line-through',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
    paddingLeft: 36,
  },
  legendChip: {
    fontSize: 11,
    ...font(800),
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 6,
    overflow: 'hidden',
  },
  legendNote: {
    fontSize: 11,
    paddingVertical: 3,
    ...font(400),
  },
});
