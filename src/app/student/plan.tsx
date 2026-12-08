import { router } from 'expo-router';
import { useState } from 'react';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CustomizePlanSheet } from '@/components/customize-plan-sheet';
import { ExportSheet } from '@/components/export-sheet';
import { Icon } from '@/components/icon';
import {
  ClassCard,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  ScreenHeader,
  SegmentedControl,
} from '@/components/ui';
import { formatOfflineTimestamp } from '@/components/ui/offline-banner';
import { WeekGrid } from '@/components/week-grid';
import { WeekNav } from '@/components/week-nav';

import { ClassKindLabels, font, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { PLAN_TABS } from '@/data/mock-schedule';
import {
  dayContent,
  hiddenCountLabel,
  initialPlanFetchErrorCopy,
  isNonNetworkPlanError,
  planChangeBanner,
} from '@/data/day-plan';
import { classesForDay, filterFieldClasses, tabCardMeta } from '@/data/field-plan';
import { hiddenIdsForDay } from '@/data/plan-mapper';
import { runningClass, weekLabel } from '@/data/plan-week';
import { localIsoDate, semesterMondays } from '@/data/semester';
import { useFieldPlan } from '@/hooks/use-field-plan';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { useNotifications } from '@/state/notifications';
import { usePlanPersonalization } from '@/state/plan-personalization';
import { usePlanRepository } from '@/state/plan-repository';

type ViewMode = 'day' | 'week';

export default function PlanScreen() {
  const theme = useTheme();
  const repo = usePlanRepository();
  // "main", "labs" or the id of a tab saved in the plan browser.
  const [activeTab, setActiveTab] = useState<string>('main');
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [exportOpen, setExportOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [dismissedBanners, setDismissedBanners] = useState<string[]>([]);
  const viewState = repo.viewState;
  const { items: notifications } = useNotifications();
  const changeBanner = viewState === 'ready' ? planChangeBanner(notifications, dismissedBanners) : null;
  const isWeek = viewMode === 'week';
  // Null follows the calendar: the live week and today's day, also after the week changes.
  const [browsedMonday, setBrowsedMonday] = useState<string | null>(null);
  const [pickedDayId, setPickedDayId] = useState<string | null>(null);
  const now = useNow();

  const mondays = semesterMondays(repo.calendar);
  const shownMonday = browsedMonday && mondays.includes(browsedMonday) ? browsedMonday : repo.weekMonday;
  const isLiveWeek = shownMonday === repo.weekMonday;
  const weekIndex = mondays.indexOf(shownMonday);
  const goToWeek = (monday: string) => setBrowsedMonday(monday === repo.weekMonday ? null : monday);
  const nowDate = localIsoDate(now);

  const { status: fieldStatus, classes: fieldClasses, reload: reloadFieldPlan } = useFieldPlan();
  const { hiddenClassIds, toggleHidden, restoreHidden } = usePlanPersonalization();
  const weekResult = repo.daysForWeek(shownMonday, fieldClasses);
  const planDays = weekResult.days;
  const fullDays = weekResult.unfilteredDays;
  const showsPlan = (viewState === 'ready' || viewState === 'offline' || viewState === 'error') && planDays.length > 0;
  const savedTab = repo.tabs.find((tab) => tab.id === activeTab);
  // A saved tab that no longer exists (e.g. after the account was deleted) falls back to "Główny".
  const showsLabs = activeTab === 'labs';

  const todayId = planDays.find((day) => day.date === nowDate)?.id;
  // Day ids repeat in every week, so today's weekday stays picked while browsing.
  const liveTodayId = repo.days.find((day) => day.date === nowDate)?.id;

  const selectedDay =
    planDays.find((day) => day.id === (pickedDayId ?? liveTodayId)) ?? planDays[0];

  // The day view works on the unfiltered day, so it can tell "all hidden" from "no classes".
  const fullDay = selectedDay ? (fullDays.find((day) => day.id === selectedDay.id) ?? selectedDay) : undefined;
  const content = fullDay
    ? dayContent({
        day: fullDay,
        tab: showsLabs ? 'labs' : 'main',
        hiddenIds: hiddenIdsForDay(fullDay, repo.effectiveHiddenIds),
        calendar: repo.calendar,
      })
    : null;
  const savedTabClasses =
    savedTab && selectedDay
      ? classesForDay(filterFieldClasses(fieldClasses, savedTab.filters), selectedDay.id)
      : [];
  const running =
    viewMode === 'day' && !savedTab && isLiveWeek && selectedDay && selectedDay.date === nowDate
      ? runningClass(selectedDay, now.getHours() * 60 + now.getMinutes(), repo.calendar)
      : null;

  const goToBrowser = () => {
    setCustomizeOpen(false);
    router.push('/student/browse');
  };
  const savedAtLabel = formatOfflineTimestamp(repo.bannerTimestamp);
  const isVersionStale = repo.staleReason === 'version-mismatch';
  const initialFetchError = initialPlanFetchErrorCopy(repo.errorCode);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={repo.isRefreshing}
            onRefresh={() => void repo.refresh({ reason: 'manual', force: true })}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }>
        <View style={styles.container}>
          {/* Header */}
          <ScreenHeader
            eyebrow={isWeek ? weekLabel(repo.calendar, shownMonday) : (selectedDay?.fullDateLabel ?? weekLabel(repo.calendar, shownMonday))}
            title="Mój plan"
            subtitle={isWeek ? undefined : (repo.groupsLabel || undefined)}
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
                  accessibilityLabel="Dostosuj plan"
                  onPress={() => setCustomizeOpen(true)}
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
            {[...PLAN_TABS, ...repo.tabs].map((tab) => {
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
              accessibilityRole="button"
              onPress={() => setCustomizeOpen(true)}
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
          {viewMode === 'day' && selectedDay ? (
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
          ) : null}

          {/* Plan states (SCRUM-59 components) */}
          {viewState === 'loading' ? (
            <LoadingState
              label="Pobieramy Twój plan…"
              hint="Po pobraniu plan zapisze się na telefonie i będzie działał też bez internetu."
            />
          ) : null}
          {viewState === 'no-network' ? (
            repo.needsGroupChoice ? (
              <ErrorState
                variant="screen"
                title="Wybierz swoje grupy"
                description="Aby zobaczyć swój plan, najpierw dokończ wybór grupy dziekańskiej i podgrup."
                onRetry={() => void repo.retry()}
                retrying={repo.retrying}
              />
            ) : !repo.isOffline && isNonNetworkPlanError(repo.errorCode) ? (
              <ErrorState
                variant="screen"
                title={initialFetchError.title}
                description={initialFetchError.description}
                onRetry={() => void repo.retry()}
                retrying={repo.retrying}
              />
            ) : (
              <ErrorState
                variant="screen"
                icon="wifioff"
                title="Brak połączenia z internetem"
                description="Pierwsze pobranie planu wymaga internetu. Potem plan zapisze się na telefonie i będzie działał też offline."
                hint="Przypomnienia o zajęciach włączą się po pobraniu planu."
                onRetry={() => void repo.retry()}
                retrying={repo.retrying}
              />
            )
          ) : null}
          {viewState === 'offline' ? (
            <OfflineBanner
              title={isVersionStale ? 'Plan może być nieaktualny' : undefined}
              storedAt={repo.bannerTimestamp}
              message={
                isVersionStale
                  ? `Plan na serwerze zmienił się od ostatniej aktualizacji${savedAtLabel ? ` (${savedAtLabel})` : ''}. Odśwież po połączeniu z internetem.`
                  : `Pokazujemy plan zapisany na telefonie${savedAtLabel ? ` (${savedAtLabel})` : ''}. Przypomnienia o zajęciach działają, a zmiany od prowadzących pojawią się po połączeniu.`
              }
            />
          ) : null}
          {viewState === 'error' ? (
            <ErrorState
              title={isVersionStale ? 'Plan może być nieaktualny' : 'Nie udało się odświeżyć planu'}
              description={
                isVersionStale
                  ? `Plan na serwerze zmienił się, ale nie udało się go pobrać. Pokazujemy zapisaną kopię${savedAtLabel ? ` (${savedAtLabel})` : ''}.`
                  : `Serwer nie odpowiada. Pokazujemy plan zapisany na telefonie${savedAtLabel ? ` (${savedAtLabel})` : ''}, więc może nie mieć najnowszych zmian.`
              }
              onRetry={() => void repo.retry()}
              retrying={repo.retrying}
            />
          ) : null}

          {/* Plan change push banner */}
          {changeBanner && !customizeOpen ? (
            <View style={[styles.pushCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.pushSource, { color: theme.textSecondary }]}>TheGoodPlanner · teraz</Text>
              <Text style={[styles.pushTitle, { color: theme.text }]}>{changeBanner.title}</Text>
              <Text style={[styles.pushBody, { color: theme.textSecondary }]}>{changeBanner.body}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zamknij powiadomienie"
                onPress={() => setDismissedBanners((ids) => [...ids, changeBanner.id])}
                style={({ pressed }) => [styles.pushClose, pressed && styles.pressed]}>
                <Text style={[styles.pushCloseText, { color: theme.primaryInk }]}>Zamknij</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Hide mode and hidden classes */}
          {showsPlan && viewMode === 'day' && !savedTab && hiding ? (
            <View style={[styles.hideBar, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.hideBarText, { color: theme.text }]}>
                Wybierz zajęcia, na które nie chodzisz. Znikną tylko z Twojego planu, grupa dalej je widzi.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setHiding(false)}
                style={({ pressed }) => [styles.hideBarButton, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
                <Text style={[styles.hideBarButtonText, { color: theme.primaryText }]}>Gotowe</Text>
              </Pressable>
            </View>
          ) : null}
          {showsPlan && viewMode === 'day' && !savedTab && !hiding && hiddenClassIds.length > 0 ? (
            <View style={[styles.hideBar, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
              <Text style={[styles.hideBarText, { color: theme.textSecondary }]}>{hiddenCountLabel(hiddenClassIds.length)}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={restoreHidden}
                style={({ pressed }) => [styles.hideBarButton, styles.outlined, { borderColor: theme.border }, pressed && styles.pressed]}>
                <Text style={[styles.hideBarButtonText, { color: theme.primaryInk }]}>Przywróć</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Hero current class card, from the clock */}
          {showsPlan && running && (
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
          {!showsPlan ? null : viewMode === 'day' && savedTab ? (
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
          ) : viewMode === 'day' && content ? (
            <View style={styles.timelineList}>
              {content.kind === 'day-off' ? (
                <EmptyState icon="cal" title="Dzień wolny" description={content.label} />
              ) : null}
              {content.kind === 'empty' ? (
                <EmptyState title={content.title} description={content.description || undefined} />
              ) : null}
              {content.kind === 'classes'
                ? content.items.map((item) => {
                    const teamsUrl = item.teamsUrl;
                    return (
                      <View key={item.id} style={styles.classWrap}>
                        <ClassCard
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
                          remote={item.remote}
                          onPressTeams={teamsUrl ? () => void Linking.openURL(teamsUrl).catch(() => undefined) : undefined}
                        />
                        {hiding ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Ukryj u mnie: ${item.title}`}
                            onPress={() => {
                              const matched = selectedDay?.classes.find((entry) => entry.id === item.id);
                              toggleHidden(matched?.seriesId ?? item.id);
                            }}
                            style={({ pressed }) => [
                              styles.hideButton,
                              { borderColor: theme.border, backgroundColor: theme.surface },
                              pressed && styles.pressed,
                            ]}>
                            <Icon name="eyeoff" size={16} color={theme.text} />
                            <Text style={[styles.hideButtonText, { color: theme.text }]}>Ukryj u mnie</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })
                : null}
            </View>
          ) : (
            <WeekGrid days={planDays} todayId={todayId} />
          )}
        </View>
      </ScrollView>
      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
      <CustomizePlanSheet
        visible={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        onNewTab={goToBrowser}
        onAddClasses={goToBrowser}
        onHideClasses={
          showsPlan
            ? () => {
                setCustomizeOpen(false);
                setViewMode('day');
                setActiveTab('main');
                setHiding(true);
              }
            : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  pushCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + Spacing.half,
    gap: Spacing.one,
  },
  pushSource: {
    fontSize: 12,
    ...font(600),
  },
  pushTitle: {
    fontSize: 15,
    ...font(700),
  },
  pushBody: {
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
  pushClose: {
    alignSelf: 'flex-end',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  pushCloseText: {
    fontSize: 13,
    ...font(700),
  },
  hideBar: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  hideBarText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.85,
    ...font(500),
  },
  hideBarButton: {
    minHeight: 36,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
  hideBarButtonText: {
    fontSize: 13,
    ...font(700),
  },
  outlined: {
    borderWidth: 1,
  },
  classWrap: {
    gap: Spacing.one + Spacing.half,
  },
  hideButton: {
    alignSelf: 'flex-start',
    minHeight: 34,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + Spacing.half,
  },
  hideButtonText: {
    fontSize: 13,
    ...font(600),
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
