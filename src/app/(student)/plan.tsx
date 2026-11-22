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
import { WeekGrid } from '@/components/week-grid';

import { ClassKindColors, font, MaxContentWidth, Spacing } from '@/constants/theme';
import {
  CURRENT_CLASS_BANNER,
  PLAN_TABS,
  USER_GROUPS_LABEL,
  WEEK_LABEL,
  type ClassKind,
  type PlanTabId,
  type ScheduleClassItem,
} from '@/data/mock-schedule';
import { useTheme } from '@/hooks/use-theme';
import { useSchedule } from '@/state/schedule-store';

type ViewMode = 'day' | 'week';

export default function PlanScreen() {
  const theme = useTheme();
  const { days } = useSchedule();
  const [activeTab, setActiveTab] = useState<PlanTabId>('main');
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [exportOpen, setExportOpen] = useState(false);
  const isWeek = viewMode === 'week';
  const [selectedDayId, setSelectedDayId] = useState<string>(days[0].id);

  const selectedDay =
    days.find((day) => day.id === selectedDayId) ?? days[0];

  const filterClasses = (classes: ScheduleClassItem[]) =>
    activeTab === 'labs' ? classes.filter((item) => item.kind === 'LAB') : classes;

  const visibleClasses = filterClasses(selectedDay.classes);
  const currentClass = selectedDay.classes.find((c) => c.id === CURRENT_CLASS_BANNER.classId);
  const showHeroCard =
    viewMode === 'day' &&
    selectedDay.id === CURRENT_CLASS_BANNER.dayId &&
    currentClass !== undefined &&
    !currentClass.cancelled;

  const kindBadgeColors = (kind: ClassKind) => ({
    bg: theme[ClassKindColors[kind].bg],
    text: theme[ClassKindColors[kind].text],
  });

  const noticeColors = (kind: ScheduleClassItem['changeKind']) => {
    switch (kind) {
      case 'odwolanie':
        return { bg: theme.dangerSoft, text: theme.danger };
      case 'dodatkowe':
        return { bg: theme.primarySoft, text: theme.primaryInk };
      default:
        return { bg: theme.warningSoft, text: theme.warning };
    }
  };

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
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={[styles.dateSubtitle, { color: theme.textSecondary }]}>
                {isWeek ? WEEK_LABEL : selectedDay.fullDateLabel}
              </Text>
              <Text style={[styles.title, { color: theme.text }]}>Mój plan</Text>
              {!isWeek && (
                <Text style={[styles.groupsSubtitle, { color: theme.textSecondary }]}>
                  {USER_GROUPS_LABEL}
                </Text>
              )}
            </View>
            {isWeek ? (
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
            )}
          </View>

          {/* Plan tabs */}
          {!isWeek && (
          <View style={styles.planTabsRow}>
            {PLAN_TABS.map((tab) => {
              const isActive = tab.id === activeTab;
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
              <Text style={[styles.planTabText, { color: theme.textSecondary }]}>
                + Zakładka
              </Text>
            </Pressable>
          </View>
          )}

          {/* Day / Week segmented control */}
          <View style={[styles.segmentedControl, { backgroundColor: theme.backgroundElement }]}>
            {(
              [
                { id: 'day', label: 'Dzień' },
                { id: 'week', label: 'Tydzień' },
              ] as const
            ).map((mode) => {
              const isActive = viewMode === mode.id;
              return (
                <Pressable
                  key={mode.id}
                  onPress={() => setViewMode(mode.id)}
                  style={[
                    styles.segmentButton,
                    isActive && [styles.segmentButtonActive, { backgroundColor: theme.surface }],
                  ]}>
                  <Text
                    style={[
                      styles.segmentText,
                      { color: isActive ? theme.text : theme.textSecondary },
                      isActive && styles.segmentTextActive,
                    ]}>
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Day strip */}
          {viewMode === 'day' && (
            <View style={styles.dayStrip}>
              {days.map((day) => {
                const isSelected = day.id === selectedDay.id;
                const dotColor = isSelected
                  ? theme.primaryText
                  : day.hasNoticeDot
                    ? theme.dotNotice
                    : 'transparent';

                return (
                  <Pressable
                    key={day.id}
                    onPress={() => setSelectedDayId(day.id)}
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

          {/* Hero current class card */}
          {showHeroCard && (
            <View style={[styles.heroCard, { backgroundColor: theme.heroCard }]}>
              <View style={styles.heroTopRow}>
                <Text style={styles.heroStatusLabel}>TERAZ</Text>
                <Text style={styles.heroRemaining}>{CURRENT_CLASS_BANNER.remainingLabel}</Text>
              </View>
              <Text style={styles.heroTitle}>{CURRENT_CLASS_BANNER.title}</Text>
              <Text style={styles.heroDetails}>
                {currentClass
                  ? `${currentClass.room} · ${currentClass.lecturer} · ${currentClass.startTime}–${currentClass.endTime}`
                  : CURRENT_CLASS_BANNER.details}
              </Text>

              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: theme.heroProgressTrack },
                ]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(CURRENT_CLASS_BANNER.progress * 100)}%` },
                  ]}
                />
              </View>

              <View style={[styles.heroBanner, { backgroundColor: theme.heroBanner }]}>
                <Icon name="bell" size={16} color="#FFFFFF" />
                <Text style={styles.heroBannerText}>{CURRENT_CLASS_BANNER.noticeText}</Text>
              </View>
            </View>
          )}

          {/* Schedule list: Day or Week */}
          {viewMode === 'day' ? (
            <View style={styles.timelineList}>
              {visibleClasses.map((item) => {
                const badgeStyle = kindBadgeColors(item.kind);
                return (
                  <View key={item.id} style={styles.timelineRow}>
                    <View style={styles.timeColumn}>
                      <Text style={[styles.startTime, { color: theme.text }]}>
                        {item.startTime}
                      </Text>
                      <Text style={[styles.endTime, { color: theme.textMuted }]}>
                        {item.endTime}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.classCard,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}>
                      <View style={styles.classCardHeader}>
                        <View style={[styles.kindBadge, { backgroundColor: badgeStyle.bg }]}>
                          <Text style={[styles.kindBadgeText, { color: badgeStyle.text }]}>
                            {item.kind}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.classTitle,
                            { color: item.cancelled ? theme.textSecondary : theme.text },
                            item.cancelled && styles.cancelled,
                          ]}>
                          {item.title}
                        </Text>
                      </View>

                      <Text style={[styles.classMeta, { color: theme.textSecondary }]}>
                        {item.room} · {item.lecturer}
                      </Text>

                      {item.changeNotice && (
                        <View
                          style={[styles.noticePill, { backgroundColor: noticeColors(item.changeKind).bg }]}>
                          <Text style={[styles.noticePillText, { color: noticeColors(item.changeKind).text }]}>
                            {item.changeNotice}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <WeekGrid days={days} todayId={CURRENT_CLASS_BANNER.dayId} />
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
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  dateSubtitle: {
    fontSize: 13,
    ...font(500),
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    ...font(800),
    letterSpacing: -0.5,
  },
  groupsSubtitle: {
    fontSize: 13,
    ...font(500),
    marginTop: 2,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  exportButton: {
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  planTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  planTabPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  dashedPill: {
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
  },
  planTabText: {
    fontSize: 13,
    ...font(600),
  },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentButtonActive: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: {
    fontSize: 14,
    ...font(500),
  },
  segmentTextActive: {
    ...font(700),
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
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 12,
    ...font(800),
    letterSpacing: 0.8,
  },
  heroRemaining: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 13,
    ...font(500),
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    ...font(800),
    marginTop: 2,
  },
  heroDetails: {
    color: 'rgba(255, 255, 255, 0.86)',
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
    backgroundColor: '#FFFFFF',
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
    color: '#FFFFFF',
    fontSize: 13,
    ...font(600),
    flex: 1,
  },
  timelineList: {
    gap: 12,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  timeColumn: {
    width: 48,
    paddingTop: 14,
    gap: 2,
  },
  startTime: {
    fontSize: 14,
    ...font(700),
  },
  endTime: {
    fontSize: 12,
    ...font(500),
  },
  classCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  classCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  kindBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  kindBadgeText: {
    fontSize: 11,
    ...font(800),
    letterSpacing: 0.3,
  },
  cancelled: {
    textDecorationLine: 'line-through',
  },
  classTitle: {
    fontSize: 15,
    ...font(700),
    flexShrink: 1,
  },
  classMeta: {
    fontSize: 13,
    ...font(500),
  },
  noticePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginTop: 2,
  },
  noticePillText: {
    fontSize: 12,
    ...font(700),
  },
});
