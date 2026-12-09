import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackHeader, Button, ErrorState, OfflineBanner, SegmentedControl } from '@/components/ui';
import { font, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import {
  type BackendImportStatusTone,
  formatBackendReportItem,
  getPlanImportErrorCopy,
  getPlanImportProgressPresentation,
  IMPORT_REPORT_COPY,
  type ImportSummaryTileTone,
} from '@/data/import-report';
import { MAX_PDF_FILES_PER_LAYOUT } from '@/data/import-file';
import {
  canAddMorePdfFiles,
  getPlanImportFormatOption,
  pdfLayoutForFormat,
  PLAN_IMPORT_FORMAT_OPTIONS,
} from '@/data/import-source';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePlanImport } from '@/hooks/use-plan-import';
import { useTheme } from '@/hooks/use-theme';

function resolveTileColor(tone: ImportSummaryTileTone, theme: ReturnType<typeof useTheme>): string {
  switch (tone) {
    case 'danger':
      return theme.danger;
    case 'warning':
      return theme.warning;
    case 'success':
      return theme.success;
    default:
      return theme.text;
  }
}

function resolveStatusToneColors(
  tone: BackendImportStatusTone,
  theme: ReturnType<typeof useTheme>,
): { bg: string; fg: string } {
  switch (tone) {
    case 'success':
      return { bg: theme.successSoft, fg: theme.success };
    case 'warning':
      return { bg: theme.warningSoft, fg: theme.warning };
    case 'danger':
      return { bg: theme.dangerSoft, fg: theme.danger };
  }
}

/** Semester plan import screen wired to `POST /imports/xlsx` and `POST /imports/pdf` (SCRUM-93, SCRUM-100). */
export default function PlanImportScreen() {
  const theme = useTheme();
  const { isOffline } = useNetworkStatus();
  const {
    phase,
    format,
    file,
    pdfFiles,
    pdfError,
    progress,
    report,
    error,
    targetCohortId,
    pickFile,
    submit,
    retry,
    reset,
    setFormat,
    removePdfFile,
  } = usePlanImport({ isOffline });

  const formatOption = getPlanImportFormatOption(format);
  const pdfLayout = pdfLayoutForFormat(format);
  const selectionEditable = phase === 'pick' || phase === 'ready' || phase === 'invalid-file';
  const canSwitchFormat = selectionEditable || (phase === 'error' && error === 'pdf-unknown-layout');
  const canAddMore =
    pdfLayout !== null &&
    selectionEditable &&
    canAddMorePdfFiles(
      pdfFiles.map((picked) => picked.asset),
      pdfLayout,
    );

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

  const fileBadgeColors = (() => {
    if (phase === 'invalid-file' || phase === 'error' || report?.outcome === 'error') {
      return { backgroundColor: theme.dangerSoft, color: theme.danger };
    }
    if (report?.outcome === 'completed-with-errors' || report?.simulated) {
      return { backgroundColor: theme.warningSoft, color: theme.warning };
    }
    return { backgroundColor: theme.successSoft, color: theme.success };
  })();

  const progressView = phase === 'uploading' ? getPlanImportProgressPresentation(progress) : null;
  const progressBarWidth: `${number}%` = progressView
    ? progressView.phase === 'processing'
      ? '100%'
      : progressView.indeterminate
        ? '20%'
        : `${progressView.percent}%`
    : '0%';

  const errorCopy = phase === 'error' && error !== null ? getPlanImportErrorCopy(error) : null;
  const statusColors = report ? resolveStatusToneColors(report.statusCard.tone, theme) : null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Import planu semestru"
          subtitle="Plik XLSX, XLS albo PDF z planem PK"
          backLabel="Wróć do panelu"
          onBack={back}
        />
      </View>

      <ScrollView contentContainerStyle={styles.main}>
        {isOffline ? (
          <OfflineBanner
            title={IMPORT_REPORT_COPY.offlineTitle}
            message={IMPORT_REPORT_COPY.offlineMessage}
          />
        ) : null}

        {canSwitchFormat ? (
          <View style={styles.gap10}>
            <SegmentedControl
              label="Format pliku"
              options={PLAN_IMPORT_FORMAT_OPTIONS}
              value={format}
              onChange={setFormat}
            />
            <Text style={[styles.small13, { color: theme.textSecondary }]}>
              {formatOption.title}: {formatOption.description}
            </Text>
          </View>
        ) : null}

        {phase === 'pick' ? (
          <View style={styles.gap12}>
            <Pressable
              accessibilityRole="button"
              onPress={pickFile}
              style={[styles.drop, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Text style={[styles.dropBadge, { backgroundColor: theme.successSoft, color: theme.success }]}>
                {formatOption.badge}
              </Text>
              <Text style={[styles.dropTitle, { color: theme.text }]}>
                {format === 'pdf-cards' ? 'Wybierz pliki PDF z kartami dni' : 'Wybierz plik z planem semestru'}
              </Text>
              <Text style={[styles.dropText, { color: theme.textSecondary }]}>{formatOption.description}</Text>
            </Pressable>
            <View style={[styles.current, { backgroundColor: theme.backgroundElement }]}>
              <Text style={[styles.currentTitle, { color: theme.text }]}>Obecny plan semestru</Text>
              <Text style={[styles.small13, { color: theme.textSecondary }]}>
                Działa bez zmian, dopóki nie zastąpisz go nowym plikiem. Wybory grup studentów zostaną zachowane.
              </Text>
            </View>
          </View>
        ) : null}

        {phase !== 'pick' && file ? (
          <View style={[styles.fileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.fileBadge, fileBadgeColors]}>{file.extension}</Text>
            <View style={styles.fileTexts}>
              <Text numberOfLines={1} style={[styles.fileName, { color: theme.text }]}>
                {file.name}
              </Text>
              <Text style={[styles.fileMeta, { color: theme.textSecondary }]}>
                {report
                  ? `${file.sizeLabel} · ${report.planVersionLabel}`
                  : file.valid
                    ? `${file.sizeLabel} · Format PK`
                    : file.sizeLabel}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zmień wybrany plik"
              onPress={reset}
              style={[styles.change, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Text style={[styles.changeText, { color: theme.primaryInk }]}>Zmień</Text>
            </Pressable>
          </View>
        ) : null}

        {pdfLayout !== null && pdfFiles.length > 0 ? (
          <View style={[styles.fileList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.fileListHead}>
              <Text style={[styles.currentTitle, styles.fileTexts, { color: theme.text }]}>
                {`Wybrane pliki (${pdfFiles.length}/${MAX_PDF_FILES_PER_LAYOUT[pdfLayout]})`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zmień wybrane pliki"
                onPress={reset}
                style={[styles.change, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <Text style={[styles.changeText, { color: theme.primaryInk }]}>Zmień</Text>
              </Pressable>
            </View>
            {pdfFiles.map((picked, index) => (
              <View key={`${picked.name}-${index}`} style={styles.fileRow}>
                <Text
                  style={[
                    styles.fileBadge,
                    picked.valid
                      ? { backgroundColor: theme.successSoft, color: theme.success }
                      : { backgroundColor: theme.dangerSoft, color: theme.danger },
                  ]}>
                  {picked.extension}
                </Text>
                <View style={styles.fileTexts}>
                  <Text numberOfLines={1} style={[styles.fileName, { color: theme.text }]}>
                    {picked.name}
                  </Text>
                  <Text style={[styles.fileMeta, { color: theme.textSecondary }]}>
                    {report ? `${picked.sizeLabel} · ${report.planVersionLabel}` : picked.sizeLabel}
                  </Text>
                </View>
                {selectionEditable ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Usuń plik ${picked.name}`}
                    onPress={() => removePdfFile(index)}
                    style={[styles.change, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                    <Text style={[styles.changeText, { color: theme.danger }]}>Usuń</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            {canAddMore ? (
              <Button label="Dodaj kolejny plik PDF" variant="secondary" onPress={pickFile} />
            ) : null}
          </View>
        ) : null}

        {phase === 'ready' && (file?.valid || pdfLayout !== null) ? (
          <View style={[styles.box, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.boxTitle, { color: theme.primaryInk }]}>Gotowy do wysłania</Text>
            <Text style={[styles.boxText, { color: theme.text }]}>
              Kliknij „{IMPORT_REPORT_COPY.replaceButtonLabel}”, aby przesłać {pdfLayout === 'cards' ? 'pliki' : 'plik'} na serwer i zastąpić istniejące
              serie zajęć wybranego rocznika. Wybory grup studentów zostaną zachowane.
            </Text>
            <Text style={[styles.small13, { color: targetCohortId ? theme.textSecondary : theme.danger }]}>
              {targetCohortId
                ? `Docelowy rocznik (ID): ${targetCohortId}`
                : 'Docelowy rocznik: nie skonfigurowano (EXPO_PUBLIC_DEFAULT_COHORT_ID)'}
            </Text>
          </View>
        ) : null}

        {phase === 'invalid-file' ? (
          <View style={[styles.box, { backgroundColor: theme.dangerSoft }]}>
            <Text style={[styles.boxTitle, { color: theme.danger }]}>Błąd weryfikacji pliku</Text>
            <Text style={[styles.boxText, { color: theme.text }]}>
              {pdfLayout !== null
                ? pdfError
                : (file?.validationError ??
                  'Wgraj plik XLSX lub XLS w formacie PK (maksymalnie 10 MB). Inne formaty nie są obsługiwane.')}
            </Text>
          </View>
        ) : null}

        {phase === 'uploading' && progressView ? (
          <View style={styles.gap10}>
            <View
              accessibilityLiveRegion="polite"
              style={[styles.checking, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.checkingHead}>
                <ActivityIndicator size="small" color={theme.primaryInk} />
                <Text style={[styles.checkingTitle, { color: theme.text }]}>{progressView.title}</Text>
              </View>
              <View style={[styles.progress, { backgroundColor: theme.backgroundElement }]}>
                <View style={[styles.progressFill, { backgroundColor: theme.primary, width: progressBarWidth }]} />
              </View>
              <Text style={[styles.progressText, { color: theme.primaryInk }]}>{progressView.label}</Text>
              <Text style={[styles.small13, { color: theme.textSecondary }]}>{progressView.subtitle}</Text>
            </View>
            <Text style={[styles.small13, { color: theme.textSecondary }]}>
              {progressView.phase === 'processing'
                ? IMPORT_REPORT_COPY.processingCancelHint
                : IMPORT_REPORT_COPY.uploadingCancelHint}
            </Text>
          </View>
        ) : null}

        {phase === 'report' && report && statusColors ? (
          <>
            <View style={styles.tiles}>
              {report.tiles.map((tile) => (
                <View key={tile.label} style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.tileValue, { color: resolveTileColor(tile.tone, theme) }]}>{tile.value}</Text>
                  <Text style={[styles.tileLabel, { color: theme.textSecondary }]}>{tile.label}</Text>
                </View>
              ))}
            </View>

            <View style={[styles.box, { backgroundColor: statusColors.bg }]}>
              <View style={styles.statusHead}>
                <Text style={[styles.boxTitle, styles.statusTitle, { color: statusColors.fg }]}>
                  {report.statusCard.title}
                </Text>
                <Text
                  style={[
                    styles.versionBadge,
                    { backgroundColor: theme.surface, borderColor: statusColors.fg, color: statusColors.fg },
                  ]}>
                  {report.statusCard.versionLabel}
                </Text>
              </View>
              <Text style={[styles.boxText, { color: theme.text }]}>{report.statusCard.description}</Text>
            </View>

            {report.errors.length > 0 ? (
              <View style={[styles.errorListBox, { backgroundColor: theme.surface, borderColor: theme.danger }]}>
                <Text accessibilityRole="header" style={[styles.errorListTitle, { color: theme.danger }]}>
                  {IMPORT_REPORT_COPY.errorsSectionTitle}
                </Text>
                {report.errors.map((err) => (
                  <View key={err.id} style={[styles.errorRow, { backgroundColor: theme.dangerSoft }]}>
                    <Text style={[styles.errorRowText, { color: theme.text }]}>{formatBackendReportItem(err)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {report.warnings.length > 0 ? (
              <View style={[styles.errorListBox, { backgroundColor: theme.surface, borderColor: theme.warning }]}>
                <Text accessibilityRole="header" style={[styles.errorListTitle, { color: theme.warning }]}>
                  {IMPORT_REPORT_COPY.warningsSectionTitle}
                </Text>
                {report.warnings.map((warn) => (
                  <View key={warn.id} style={[styles.errorRow, { backgroundColor: theme.warningSoft }]}>
                    <Text style={[styles.errorRowText, { color: theme.text }]}>{formatBackendReportItem(warn)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {report.fixAndReuploadNote ? (
              <View style={[styles.box, { backgroundColor: theme.warningSoft }]}>
                <Text style={[styles.boxText, { color: theme.text }]}>{report.fixAndReuploadNote}</Text>
              </View>
            ) : null}
          </>
        ) : null}

        {phase === 'error' && errorCopy ? (
          <ErrorState
            variant="banner"
            title={errorCopy.title}
            description={errorCopy.description}
            hint={errorCopy.hint}
            onRetry={errorCopy.retryable && !isOffline ? retry : undefined}
            retryLabel={IMPORT_REPORT_COPY.retryButtonLabel}
          />
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <View style={[styles.shellWidth, styles.footerInner]}>
          {phase === 'pick' ? (
            <Button
              label={
                format === 'pdf-cards'
                  ? 'Wybierz pliki PDF'
                  : format === 'pdf-grid'
                    ? 'Wybierz plik PDF'
                    : 'Wybierz plik XLSX / XLS'
              }
              onPress={pickFile}
            />
          ) : null}
          {phase === 'ready' ? (
            <Button
              label={isOffline ? IMPORT_REPORT_COPY.offlineButtonLabel : IMPORT_REPORT_COPY.replaceButtonLabel}
              disabled={isOffline}
              onPress={isOffline ? undefined : submit}
            />
          ) : null}
          {phase === 'invalid-file' && (format !== 'pdf-cards' || pdfFiles.length === 0) ? (
            <Button label={IMPORT_REPORT_COPY.pickOtherButtonLabel} onPress={pickFile} />
          ) : null}
          {phase === 'invalid-file' && format === 'pdf-cards' && pdfFiles.length > 0 ? (
            <Button label="Wyczyść listę plików" variant="secondary" onPress={reset} />
          ) : null}
          {phase === 'uploading' && progressView ? (
            <Button
              label={progressView.phase === 'processing' ? 'Przetwarzanie na serwerze…' : 'Wysyłanie pliku…'}
              loading
              disabled
            />
          ) : null}
          {phase === 'report' && report?.primaryAction === 'reupload-corrected' ? (
            <Button label={IMPORT_REPORT_COPY.reuploadButtonLabel} onPress={pickFile} />
          ) : null}
          {phase === 'report' && report?.primaryAction === 'done' ? (
            <Button label={IMPORT_REPORT_COPY.doneButtonLabel} variant="secondary" onPress={back} />
          ) : null}
          {phase === 'error' && errorCopy ? (
            <Button
              label={IMPORT_REPORT_COPY.pickOtherButtonLabel}
              variant={errorCopy.retryable ? 'secondary' : 'primary'}
              onPress={pickFile}
            />
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  shellWidth: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  main: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  gap12: { gap: Spacing.md },
  gap10: { gap: 10 },
  drop: {
    borderRadius: Radius.xxl,
    borderWidth: 2,
    borderStyle: 'dashed',
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 10,
  },
  dropBadge: {
    paddingHorizontal: Spacing.lg,
    height: 48,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 48,
    fontSize: 13,
    ...font(800),
  },
  dropTitle: { fontSize: 16, textAlign: 'center', ...font(800) },
  dropText: { fontSize: 13, lineHeight: 18.85, textAlign: 'center', ...font(400) },
  current: { borderRadius: Radius.xl, paddingVertical: Spacing.md, paddingHorizontal: 14, gap: Spacing.xs },
  currentTitle: { fontSize: 14, ...font(700) },
  small13: { fontSize: 13, lineHeight: 18.85, ...font(400) },
  fileCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  fileBadge: {
    width: 48,
    height: 44,
    borderRadius: Radius.md,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 44,
    fontSize: 12,
    ...font(800),
  },
  fileTexts: { flex: 1, minWidth: 0, gap: Spacing.half },
  fileList: { borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.lg, gap: Spacing.md },
  fileListHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  fileName: { fontSize: 15, ...font(700) },
  fileMeta: { fontSize: 12, ...font(400) },
  change: {
    height: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  changeText: { fontSize: 13, ...font(700) },
  checking: { borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.lg, gap: Spacing.md },
  checkingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkingTitle: { fontSize: 16, ...font(800) },
  progress: { height: 8, borderRadius: Radius.xs, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: Radius.xs },
  progressText: { fontSize: 13, ...font(700) },
  tiles: { flexDirection: 'row', gap: Spacing.sm },
  tile: { flex: 1, borderRadius: Radius.lg, borderWidth: 1, padding: 10, gap: Spacing.half },
  tileValue: { fontSize: 20, ...font(800) },
  tileLabel: { fontSize: 12, ...font(400) },
  box: { borderRadius: Radius.xl, padding: 14, gap: 6 },
  boxTitle: { fontSize: 15, ...font(800) },
  boxText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
  statusHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  statusTitle: { flex: 1, minWidth: 0 },
  versionBadge: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.half,
    fontSize: 12,
    overflow: 'hidden',
    ...font(700),
  },
  errorListBox: { borderRadius: Radius.xl, borderWidth: 1, padding: 14, gap: Spacing.sm },
  errorListTitle: { fontSize: 12, letterSpacing: 0.6, ...font(800) },
  errorRow: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: Spacing.md },
  errorRowText: { fontSize: 13, lineHeight: 18.85, ...font(600) },
  footer: { paddingTop: Spacing.md, paddingHorizontal: Spacing.xl, paddingBottom: Spacing.md, borderTopWidth: 1 },
  footerInner: { gap: Spacing.sm },
});
