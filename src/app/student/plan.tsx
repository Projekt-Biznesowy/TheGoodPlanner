import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExportSheet } from '@/components/export-sheet';
import { Icon } from '@/components/icon';
import { ClassCard, ErrorState, LoadingState, ScreenHeader, SegmentedControl } from '@/components/ui';
import { WeekGrid } from '@/components/week-grid';
import { WeekNav } from '@/components/week-nav';

import { ClassKindLabels, font, MaxContentWidth, Spacing } from '@/constants/theme';
import {
  PLAN_TABS,
  SCHEDULE_DAYS,
  USER_GROUPS_LABEL,
  type ScheduleClassItem,
} from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { classesForDay, filterFieldClasses, mergeAddedIntoDays, tabCardMeta } from '@/data/field-plan';
import { groupsHeader } from '@/data/groups';
import { plannedAdditions } from '@/data/plan-personalization';
import { browsedWeek, runningClass, weekLabel } from '@/data/plan-week';
import { localIsoDate, semesterMondays } from '@/data/semester';
import { useFieldPlan } from '@/hooks/use-field-plan';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { usePlanPersonalization } from '@/state/plan-personalization';
import { useSession } from '@/state/session';
import { useSchedule } from '@/state/schedule-store';

type ViewMode = 'day' | 'week';

export default function PlanScreen() {
  const theme = useTheme();
  const { days, series, weekMonday } = useSchedule();
  const { user } = useSession();
  // Groups chosen at onboarding; the "KONTA DEMO" student keeps the default label.
  const groupsLabel = user?.groups ? groupsHeader(user.groups) : USER_GROUPS_LABEL;
  // "main", "labs" or the id of a tab saved in the plan browser.
  const [activeTab, setActiveTab] = useState<string>('main');
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [exportOpen, setExportOpen] = useState(false);
  const isWeek = viewMode === 'week';
  // Null follows the calendar: the live week and today's day, also after the week changes.
  const [browsedMonday, setBrowsedMonday] = useState<string | null>(null);
  const [pickedDayId, setPickedDayId] = useState<string | null>(null);
  const now = useNow();

  // The live week carries lecturers' changes; any other week comes from the series.
  const shownMonday = browsedMonday ?? weekMonday;
  const isLiveWeek = shownMonday === weekMonday;
  const shownDays = browsedWeek({
    live: days,
    base: SCHEDULE_DAYS,
    series,
    calendar: WINTER_SEMESTER_2026,
    liveMonday: weekMonday,
    monday: shownMonday,
  });
  const mondays = semesterMondays(WINTER_SEMESTER_2026);
  const weekIndex = mondays.indexOf(shownMonday);
  const goToWeek = (monday: string) => setBrowsedMonday(monday === weekMonday ? null : monday);
  const nowDate = localIsoDate(now);

  const { status: fieldStatus, classes: fieldClasses, reload: reloadFieldPlan } = useFieldPlan();
  const { addedClasses, tabs } = usePlanPersonalization();
  // Classes added in the browser join the plan from their saved copies, refreshed once the field plan loads,
  // so the plan never waits for the network.
  // Added classes meet every week, so they join whichever week is shown.
  const planDays = mergeAddedIntoDays(shownDays, plannedAdditions(addedClasses, fieldClasses));
  const savedTab = tabs.find((tab) => tab.id === activeTab);
  // A saved tab that no longer exists (e.g. after the account was deleted) falls back to "Główny".
  const showsLabs = activeTab === 'labs';

  const todayId = planDays.find((day) => day.date === nowDate)?.id;
  // Day ids repeat in every week, so today's weekday stays picked while browsing.
  const liveTodayId = days.find((day) => day.date === nowDate)?.id;

  const selectedDay =
    planDays.find((day) => day.id === (pickedDayId ?? liveTodayId)) ?? planDays[0];

  const filterClasses = (classes: ScheduleClassItem[]) =>
    showsLabs ? classes.filter((item) => item.kind === 'lab') : classes;

  const visibleClasses = filterClasses(selectedDay.classes);
  const savedTabClasses = savedTab
    ? classesForDay(filterFieldClasses(fieldClasses, savedTab.filters), selectedDay.id)
    : [];
  const running =
    viewMode === 'day' && !savedTab && isLiveWeek && selectedDay.date === nowDate
      ? runningClass(selectedDay, now.getHours() * 60 + now.getMinutes(), WINTER_SEMESTER_2026)
      : null;

  const handlePocAction = (title: string) => {
    Alert.alert(title, 'To jest wstępny widok PoC — akcja zostanie podpięta w kolejnych etapach.');
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Header */}
          <ScreenHeader
            eyebrow={isWeek ? weekLabel(WINTER_SEMESTER_2026, shownMonday) : selectedDay.fullDateLabel}
            title="Mój plan"
            subtitle={isWeek ? undefined : groupsLabel}
            right={
              isWeek ? (
                <Pressable
                  accessibilityLabel="Eksportuj plan"
                  onPress={() => setExportOpen(true)}
                  style={({ pressed }) => [
                    styles.addButton,
                    styles.exportButton,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                    pressed && styles.pressed,
                  ]}>
                  <Icon name="download" size={20} color={theme.text} />
                </Pressable>
              ) : (
                <Pressable
                  accessibilityLabel="Dodaj element do planu"
                  onPress={() => handlePocAction('Dodaj do planu')}
                  style={({ pressed }) => [
                    styles.addButton,
                    { backgroundColor: theme.primary },
                    pressed && styles.pressed,
                  ]}>
                  <Icon name="plus" size={22} color={theme.primaryText} />
                </Pressable>
              )
            }
          />

          {/* Plan tabs */}
          {!isWeek && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.planTabsRow}>
            {[...PLAN_TABS, ...tabs].map((tab) => {
              const isActive = tab.id === (savedTab?.id ?? (showsLabs ? 'labs' : 'main'));
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={({ pressed }) => [
                    styles.planTabPill,
                    {
                      backgroundColor: isActive ? theme.primary : theme.surface,
                      borderColor: isActive ? theme.primary : theme.border,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <Text
                    style={[
                      styles.planTabText,
                      { color: isActive ? theme.primaryText : theme.text },
                    ]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => handlePocAction('Nowa zakładka')}
              style={({ pressed }) => [
                styles.planTabPill,
                styles.dashedPill,
                {
                  borderColor: theme.borderDashed,
                },
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.planTabText, { color: theme.primaryInk }]}>
                + Zakładka
              </Text>
            </Pressable>
          </ScrollView>
          )}

          {/* Day / Week segmented control */}
          <SegmentedControl
            options={[
              { value: 'day', label: 'Dzień' },
              { value: 'week', label: 'Tydzień' },
            ]}
            value={viewMode}
            onChange={setViewMode}
          />

          {isWeek && (
            <WeekNav
              onPrevious={weekIndex > 0 ? () => goToWeek(mondays[weekIndex - 1]) : undefined}
              onNext={weekIndex < mondays.length - 1 ? () => goToWeek(mondays[weekIndex + 1]) : undefined}
              onCurrent={isLiveWeek ? undefined : () => setBrowsedMonday(null)}
            />
          )}

          {/* Day strip */}
          {viewMode === 'day' && (
            <View style={styles.dayStrip}>
              {planDays.map((day) => {
                const isSelected = day.id === selectedDay.id;
                const dotColor = isSelected
                  ? theme.primaryText
                  : day.hasNoticeDot
                    ? theme.dotNotice
                    : 'transparent';

                return (
                  <Pressable
                    key={day.id}
                    onPress={() => setPickedDayId(day.id)}
                    style={({ pressed }) => [
                      styles.dayTile,
                      {
                        backgroundColor: isSelected ? theme.primary : theme.surface,
                        borderColor: isSelected ? theme.primary : theme.border,
                      },
                      pressed && styles.pressed,
                    ]}>
                    <Text
                      style={[
                        styles.dayShortLabel,
                        { color: isSelected ? theme.primaryText : theme.textSecondary },
                      ]}>
                      {day.shortLabel}
                    </Text>
                    <Text
                      style={[
                        styles.dayNumber,
                        { color: isSelected ? theme.primaryText : theme.text },
                      ]}>
                      {day.dayNumber}
                    </Text>
                    <View style={[styles.dayDot, { backgroundColor: dotColor }]} />
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Hero current class card, from the clock */}
          {running && (
            <View style={[styles.heroCard, { backgroundColor: theme.heroCard }]}>
              <View style={styles.heroTopRow}>
                <Text style={[styles.heroStatusLabel, { color: theme.heroText }]}>TERAZ</Text>
                <Text style={[styles.heroRemaining, { color: theme.heroTextMuted }]}>
                  do końca {running.remainingMinutes} min
                </Text>
              </View>
              <Text style={[styles.heroTitle, { color: theme.heroText }]}>
                {running.item.title} · {ClassKindLabels[running.item.kind]}
              </Text>
              <Text style={[styles.heroDetails, { color: theme.heroTextMuted }]}>
                {`${running.item.room} · ${running.item.lecturer} · ${running.item.startTime}–${running.item.endTime}`}
              </Text>

              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: theme.heroProgressTrack },
                ]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round(running.progress * 100)}%`,
                      backgroundColor: theme.heroText,
                    },
                  ]}
                />
              </View>

              {running.item.changeNotice ? (
                <View style={[styles.heroBanner, { backgroundColor: theme.heroBanner }]}>
                  <Icon name="bell" size={16} color={theme.heroText} />
                  <Text style={[styles.heroBannerText, { color: theme.heroText }]}>
                    {running.item.changeNotice}
                  </Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Schedule list: Day or Week */}
          {viewMode === 'day' && savedTab ? (
            <View style={styles.timelineList}>
              {fieldStatus === 'loading' ? <LoadingState variant="cards" count={2} /> : null}
              {fieldStatus === 'error' ? (
                <ErrorState title="Nie udało się wczytać planu kierunku" onRetry={reloadFieldPlan} />
              ) : null}
              {fieldStatus === 'ready' && savedTabClasses.length === 0 ? (
                <Text style={[styles.savedTabEmpty, { color: theme.textSecondary }]}>
                  Brak zajęć z tej zakładki tego dnia
                </Text>
              ) : null}
              {fieldStatus === 'ready'
                ? savedTabClasses.map((item) => (
                    <ClassCard
                      key={item.id}
                      startTime={item.startTime}
                      endTime={item.endTime}
                      kind={item.kind}
                      title={item.title}
                      meta={tabCardMeta(item)}
                      changeNotice={item.changeNotice}
                      changeKind={item.changeKind}
                      cancelled={item.cancelled}
                    />
                  ))
                : null}
            </View>
          ) : viewMode === 'day' ? (
            <View style={styles.timelineList}>
              {visibleClasses.map((item) => (
                <ClassCard
                  key={item.id}
                  startTime={item.startTime}
                  endTime={item.endTime}
                  kind={item.kind}
                  title={item.title}
                  meta={
                    item.groupLabel
                      ? `${item.room} · ${item.groupLabel} · ${item.lecturer}`
                      : `${item.room} · ${item.lecturer}`
                  }
                  changeNotice={item.changeNotice}
                  changeKind={item.changeKind}
                  cancelled={item.cancelled}
                />
              ))}
            </View>
          ) : (
            <WeekGrid days={planDays} todayId={todayId} />
          )}
        </View>
      </ScrollView>
      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButton: {
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  planTabsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  savedTabEmpty: {
    paddingVertical: Spacing.four,
    textAlign: 'center',
  },
  planTabPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  dashedPill: {
    borderStyle: 'dashed',
  },
  planTabText: {
    fontSize: 13,
    ...font(600),
  },
  dayStrip: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  dayTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  dayShortLabel: {
    fontSize: 12,
    ...font(600),
  },
  dayNumber: {
    fontSize: 17,
    ...font(800),
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 2,
  },
  heroCard: {
    borderRadius: 20,
    padding: 18,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroStatusLabel: {
    fontSize: 12,
    ...font(800),
    letterSpacing: 0.8,
  },
  heroRemaining: {
    fontSize: 13,
    ...font(500),
  },
  heroTitle: {
    fontSize: 21,
    ...font(800),
    marginTop: 2,
  },
  heroDetails: {
    fontSize: 13,
    ...font(500),
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 6,
    marginBottom: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  heroBannerText: {
    fontSize: 13,
    ...font(600),
    flex: 1,
  },
  timelineList: {
    gap: 12,
  },
});
