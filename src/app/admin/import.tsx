import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackHeader, Button } from '@/components/ui';
import { font, MaxContentWidth } from '@/constants/theme';
import {
  convertXlsToXlsxBuffer,
  createStoredPlanRecord,
  formatFileSize,
  readPickedFileBytes,
  standardizePlanFileName,
  StoredPlanRecord,
  SupportedPlanFormat,
  validatePlanFile,
} from '@/data/import-file';
import {
  buildImportReport,
  buildProgressSteps,
  canReplaceSemesterPlan,
  extractSheetRows,
  formatImportProgress,
  formatImportRowError,
  formatSummaryTiles,
  IMPORT_REPORT_COPY,
  type ImportCheckProgress,
  type ImportReport,
  resolveImportResultActions,
} from '@/data/import-report';
import { parsePlanToStructuredJson, StructuredPlan } from '@/data/plan-parser';
import { useTheme } from '@/hooks/use-theme';
import { checkPlanPersistence, planStorageService } from '@/services/plan-storage';

type Step = 'pick' | 'checking' | 'result';

interface PickedFile {
  name: string;
  size: string;
  kind: SupportedPlanFormat | 'unsupported';
  extension: string;
  errorMessage?: string;
}

const CHECK_DELAY_MS = 900;

/** Semester plan import from AdminImport.dc.html (Figma "Administrator · Import XLSX", SCRUM-39 / SCRUM-76). */
export default function PlanImportScreen() {
  const theme = useTheme();
  const [step, setStep] = useState<Step>('pick');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [progress, setProgress] = useState<ImportCheckProgress | null>(null);
  const [storedRecord, setStoredRecord] = useState<StoredPlanRecord | null>(null);
  const [structuredPlan, setStructuredPlan] = useState<StructuredPlan | null>(null);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [conversionNote, setConversionNote] = useState<string | null>(null);
  const [replaced, setReplaced] = useState(false);

  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    for (const handle of timers.current) {
      clearTimeout(handle);
    }
    timers.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, []);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

  const changeFile = () => {
    runIdRef.current += 1;
    clearTimers();
    setStep('pick');
    setProgress(null);
    setStoredRecord(null);
    setStructuredPlan(null);
    setImportReport(null);
    setConversionNote(null);
    setReplaced(false);
  };

  const handleReplacePlan = async () => {
    if (!canReplaceSemesterPlan(importReport, hasError, replaced)) {
      return;
    }

    if (storedRecord) {
      planStorageService.setActivePlan(storedRecord.id);

      const check = await checkPlanPersistence(storedRecord.id);
      console.log('[TheGoodPlanner] Sprawdzenie zapisu pliku po kliknięciu "Zastąp plan":', {
        id: check.id,
        standardizedName: check.standardizedName,
        aktywny: check.isActive ? 'TAK' : 'NIE',
        plikFizycznyUtworzony: check.diskFileCreated || Boolean(check.localFilePath),
        sciezkaPliku: check.localFilePath ?? '(brak ścieżki natywnej / środowisko web)',
        plikJsonUtworzony: check.diskJsonCreated || Boolean(check.localJsonPath),
        sciezkaJson: check.localJsonPath ?? '(brak ścieżki natywnej / środowisko web)',
        rozmiarBajtow: check.fileSizeBytes,
      });
    }
    if (mountedRef.current) {
      setReplaced(true);
    }
  };

  const pick = async () => {
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    clearTimers();

    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (!mountedRef.current || runIdRef.current !== runId) {
      return;
    }
    if (result.canceled || result.assets.length === 0) {
      return;
    }

    const asset = result.assets[0];
    const validation = validatePlanFile(asset.name, asset.size);

    setFile({
      name: asset.name,
      size: formatFileSize(asset.size),
      kind: validation.kind,
      extension: validation.extension,
      errorMessage: validation.error,
    });
    setProgress(null);
    setReplaced(false);
    setConversionNote(null);
    setStoredRecord(null);
    setStructuredPlan(null);
    setImportReport(null);

    if (!validation.valid) {
      setStep('result');
      return;
    }

    setStep('checking');

    try {
      const filePayload = await readPickedFileBytes(asset);
      if (!mountedRef.current || runIdRef.current !== runId) {
        return;
      }

      if (!filePayload) {
        setImportReport(buildImportReport(null));
        setStep('result');
        return;
      }

      let targetData: ArrayBuffer | Uint8Array | string = filePayload.data;
      let targetSize = filePayload.byteLength;
      let convertedFromXls = false;
      let nextConversionNote: string | null = null;

      if (validation.kind === 'xls') {
        const conversion = convertXlsToXlsxBuffer(filePayload.data);
        targetData = conversion.buffer;
        targetSize = conversion.convertedSize;
        convertedFromXls = true;
        nextConversionNote = `Przekonwertowano XLS → XLSX (${formatFileSize(conversion.originalSize)} → ${formatFileSize(conversion.convertedSize)}, -${conversion.savedPercent}%)`;
      }

      const rawRows = extractSheetRows(targetData);
      const structured = parsePlanToStructuredJson(targetData, asset.name);
      const report = buildImportReport(structured, rawRows);
      const realTotalRows = Math.max(1, rawRows.length || structured._meta.totalZajecia);
      const progressSteps = buildProgressSteps(realTotalRows, 4);

      let nextRecord: StoredPlanRecord | null = null;
      if (report.summary.errorCount === 0) {
        const standardizedName = standardizePlanFileName(asset.name, {
          targetExtension: 'xlsx',
        });

        nextRecord = createStoredPlanRecord({
          originalName: asset.name,
          standardizedName,
          format: 'xlsx',
          sizeBytes: targetSize,
          semester: 'Zimowy 2026/27',
          uploader: 'admin@pk.edu.pl',
          convertedFromXls,
          totalRows: structured._meta.totalZajecia,
          sheetNames: structured.wydzial.oferty.map((o) => o.etykieta),
        });

        planStorageService.savePlan({
          record: nextRecord,
          structuredPlan: structured,
          rawBytes: targetData,
          activate: false,
        });

        planStorageService.persistToDisk(nextRecord.id).catch((err) => {
          console.warn('[TheGoodPlanner] Nie udało się zapisać fizycznie na dysku:', err);
        });
      }

      setProgress(progressSteps[0]);

      progressSteps.slice(1).forEach((stepProgress, index) => {
        const delay = Math.round(((index + 1) / progressSteps.length) * CHECK_DELAY_MS);
        const handle = setTimeout(() => {
          if (!mountedRef.current || runIdRef.current !== runId) {
            return;
          }
          setProgress(stepProgress);
        }, delay);
        timers.current.push(handle);
      });

      const finalHandle = setTimeout(() => {
        if (!mountedRef.current || runIdRef.current !== runId) {
          return;
        }
        setConversionNote(nextConversionNote);
        setStructuredPlan(structured);
        setImportReport(report);
        setStoredRecord(nextRecord);
        setStep('result');
      }, CHECK_DELAY_MS);
      timers.current.push(finalHandle);
    } catch (err) {
      console.warn('[TheGoodPlanner] Błąd podczas wczytywania/parsowania pliku:', err);
      if (!mountedRef.current || runIdRef.current !== runId) {
        return;
      }
      setImportReport(buildImportReport(null));
      setStep('result');
    }
  };

  const ok = file?.kind === 'xlsx' || file?.kind === 'xls';
  const hasError = !ok || Boolean(file?.errorMessage);
  const reportErrors = importReport?.errors ?? [];
  const hasReportErrors = !hasError && (importReport ? importReport.summary.errorCount > 0 : true);
  const resultAction = resolveImportResultActions(importReport, hasError, replaced);
  const tiles = importReport ? formatSummaryTiles(importReport.summary) : [];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Import planu semestru"
          subtitle="Plik XLSX lub XLS w formacie PK"
          backLabel="Wróć do panelu"
          onBack={back}
        />
      </View>

      <ScrollView contentContainerStyle={styles.main}>
        {step === 'pick' ? (
          <View style={styles.gap12}>
            <Pressable
              accessibilityRole="button"
              onPress={pick}
              style={[styles.drop, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Text style={[styles.dropBadge, { backgroundColor: theme.successSoft, color: theme.success }]}>
                XLSX / XLS
              </Text>
              <Text style={[styles.dropTitle, { color: theme.text }]}>Wybierz plik z planem semestru</Text>
              <Text style={[styles.dropText, { color: theme.textSecondary }]}>
                Plik XLSX lub XLS w formacie PK (maksymalnie 15 MB). Formaty PDF i CSV nie są bezpośrednio importowane.
              </Text>
            </Pressable>
            <View style={[styles.current, { backgroundColor: theme.backgroundElement }]}>
              <Text style={[styles.currentTitle, { color: theme.text }]}>Obecny plan: semestr zimowy 2026/27</Text>
              <Text style={[styles.small13, { color: theme.textSecondary }]}>
                Wgrany 1.10.2026. Działa, dopóki go nie zastąpisz. Wybory grup studentów zostaną zachowane.
              </Text>
            </View>
          </View>
        ) : null}

        {step !== 'pick' && file ? (
          <View style={[styles.fileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text
              style={[
                styles.fileBadge,
                !hasError && (!hasReportErrors || step === 'checking')
                  ? { backgroundColor: theme.successSoft, color: theme.success }
                  : { backgroundColor: theme.dangerSoft, color: theme.danger },
              ]}>
              {file.extension}
            </Text>
            <View style={styles.fileTexts}>
              <Text numberOfLines={1} style={[styles.fileName, { color: theme.text }]}>
                {file.name}
              </Text>
              <Text style={[styles.fileMeta, { color: theme.textSecondary }]}>
                {!hasError
                  ? `${file.size} · ${storedRecord?.totalRows ? `${storedRecord.totalRows} zajęć` : 'PK Format'}`
                  : file.size}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={changeFile}
              style={[styles.change, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Text style={[styles.changeText, { color: theme.primaryInk }]}>Zmień</Text>
            </Pressable>
          </View>
        ) : null}

        {step === 'checking' ? (
          <View style={styles.gap10}>
            <View
              accessibilityLiveRegion="polite"
              style={[styles.checking, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.checkingHead}>
                <ActivityIndicator size="small" color={theme.primaryInk} />
                <Text style={[styles.checkingTitle, { color: theme.text }]}>{IMPORT_REPORT_COPY.checkingTitle}</Text>
              </View>
              <View style={[styles.progress, { backgroundColor: theme.backgroundElement }]}>
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: theme.primary, width: `${progress ? progress.percent : 15}%` },
                  ]}
                />
              </View>
              <Text style={[styles.progressText, { color: theme.primaryInk }]}>
                {progress ? formatImportProgress(progress) : IMPORT_REPORT_COPY.readingFileLabel}
              </Text>
              <Text style={[styles.small13, { color: theme.textSecondary }]}>
                {IMPORT_REPORT_COPY.checkingSubtitle}
              </Text>
            </View>
            <Text style={[styles.small13, { color: theme.textSecondary }]}>
              Obecny plan działa bez zmian, dopóki go nie zastąpisz. Możesz zamknąć ten ekran: wynik sprawdzenia
              przyjdzie w powiadomieniu.
            </Text>
          </View>
        ) : null}

        {step === 'result' && !hasError && importReport ? (
          <>
            <View style={styles.tiles}>
              {tiles.map((tile) => (
                <View key={tile.label} style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text
                    style={[
                      styles.tileValue,
                      {
                        color:
                          tile.tone === 'danger'
                            ? theme.danger
                            : tile.tone === 'success'
                              ? theme.success
                              : theme.text,
                      },
                    ]}>
                    {tile.value}
                  </Text>
                  <Text style={[styles.tileLabel, { color: theme.textSecondary }]}>{tile.label}</Text>
                </View>
              ))}
            </View>

            {conversionNote ? (
              <View style={[styles.box, { backgroundColor: theme.primarySoft }]}>
                <Text style={[styles.boxTitle, { color: theme.primaryInk }]}>Standaryzacja formatu</Text>
                <Text style={[styles.boxText, { color: theme.text }]}>{conversionNote}</Text>
              </View>
            ) : null}

            {hasReportErrors ? (
              <>
                <View style={[styles.errorListBox, { backgroundColor: theme.surface, borderColor: theme.danger }]}>
                  <Text accessibilityRole="header" style={[styles.errorListTitle, { color: theme.danger }]}>
                    {IMPORT_REPORT_COPY.errorsSectionTitle}
                  </Text>
                  {reportErrors.map((err) => (
                    <View key={err.id} style={[styles.errorRow, { backgroundColor: theme.dangerSoft }]}>
                      <Text style={[styles.errorRowText, { color: theme.text }]}>
                        {formatImportRowError(err)}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={[styles.box, { backgroundColor: theme.warningSoft }]}>
                  <Text style={[styles.boxText, { color: theme.text }]}>
                    {IMPORT_REPORT_COPY.fixAndReuploadNote}
                  </Text>
                </View>
              </>
            ) : (
              <>
                <View style={[styles.box, { backgroundColor: theme.successSoft }]}>
                  <Text style={[styles.boxTitle, { color: theme.success }]}>Plik przyjęty i zarejestrowany</Text>
                  <Text style={[styles.boxText, { color: theme.text }]}>
                    {storedRecord
                      ? `Nazwa: ${storedRecord.standardizedName}\nID w magazynie: ${storedRecord.id}\nSemestr: ${storedRecord.semester}\nWgrywający: ${storedRecord.uploader}\nData: ${new Date(storedRecord.uploadDate).toLocaleString('pl-PL')}`
                      : 'Parser przypisze grupy automatycznie. Wybory grup studentów zostaną zachowane.'}
                  </Text>
                </View>

                {structuredPlan?.wydzial.oferty && structuredPlan.wydzial.oferty.length > 0 ? (
                  <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
                    <Text style={[styles.boxTitle, { color: theme.text }]}>
                      Wykryte oferty i pasma semestralne ({structuredPlan.wydzial.oferty.length})
                    </Text>
                    <View style={styles.ofertyGrid}>
                      {structuredPlan.wydzial.oferty.map((o) => {
                        const count = o.plan.reduce((sum, d) => sum + d.zajecia.length, 0);
                        return (
                          <View key={o.id} style={[styles.ofertaCard, { backgroundColor: theme.backgroundElement }]}>
                            <Text style={[styles.ofertaEtykieta, { color: theme.text }]}>{o.etykieta}</Text>
                            <Text style={[styles.ofertaDetails, { color: theme.textSecondary }]}>
                              {o.kierunek ?? 'Wspólny'} {o.specjalnosc ? `· ${o.specjalnosc}` : ''}
                            </Text>
                            <Text style={[styles.ofertaBadge, { color: theme.primaryInk }]}>
                              {count} {count === 1 ? 'zajęcie' : 'zajęć'}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                {replaced ? (
                  <Text style={[styles.replaced, { backgroundColor: theme.primarySoft, color: theme.primaryInk }]}>
                    Plan semestru zastąpiony. Zapisano wyniki standaryzacji i ustrukturyzowany JSON. Aplikacje studentów dostały sygnał „plan zmieniony”.
                  </Text>
                ) : null}
              </>
            )}
          </>
        ) : null}

        {step === 'result' && hasError ? (
          <View style={[styles.box, { backgroundColor: theme.dangerSoft }]}>
            <Text style={[styles.boxTitle, { color: theme.danger }]}>Błąd weryfikacji pliku</Text>
            <Text style={[styles.boxText, { color: theme.text }]}>
              {file?.errorMessage ??
                'Wgraj plik XLSX lub XLS w formacie PK (maksymalnie 15 MB). Inne formaty nie są obsługiwane.'}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <View style={[styles.shellWidth, styles.footerInner]}>
          {step === 'pick' ? <Button label="Wybierz plik XLSX / XLS" onPress={pick} /> : null}
          {step === 'checking' ? <Button label="Sprawdzanie pliku…" disabled /> : null}
          {step === 'result' && resultAction === 'replace' ? (
            <Button label={IMPORT_REPORT_COPY.replaceButtonLabel} onPress={handleReplacePlan} />
          ) : null}
          {step === 'result' && resultAction === 'reupload-corrected' ? (
            <Button label={IMPORT_REPORT_COPY.reuploadButtonLabel} onPress={pick} />
          ) : null}
          {step === 'result' && resultAction === 'done' ? (
            <Button label={IMPORT_REPORT_COPY.doneButtonLabel} variant="secondary" onPress={back} />
          ) : null}
          {step === 'result' && resultAction === 'pick-other' ? (
            <Button label={IMPORT_REPORT_COPY.pickOtherButtonLabel} onPress={pick} />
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
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 16,
  },
  gap12: { gap: 12 },
  gap10: { gap: 10 },
  drop: {
    borderRadius: 18,
    borderWidth: 2,
    borderStyle: 'dashed',
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 10,
  },
  dropBadge: {
    paddingHorizontal: 16,
    height: 48,
    borderRadius: 14,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 48,
    fontSize: 13,
    ...font(800),
  },
  dropTitle: { fontSize: 16, textAlign: 'center', ...font(800) },
  dropText: { fontSize: 13, lineHeight: 18.85, textAlign: 'center', ...font(400) },
  current: { borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  currentTitle: { fontSize: 14, ...font(700) },
  small13: { fontSize: 13, lineHeight: 18.85, ...font(400) },
  fileCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fileBadge: {
    width: 48,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 44,
    fontSize: 12,
    ...font(800),
  },
  fileTexts: { flex: 1, minWidth: 0, gap: 2 },
  fileName: { fontSize: 15, ...font(700) },
  fileMeta: { fontSize: 12, ...font(400) },
  change: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  changeText: { fontSize: 13, ...font(700) },
  checking: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  checkingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkingTitle: { fontSize: 16, ...font(800) },
  progress: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
  progressText: { fontSize: 13, ...font(700) },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 10, gap: 2 },
  tileValue: { fontSize: 20, ...font(800) },
  tileLabel: { fontSize: 12, ...font(400) },
  box: { borderRadius: 16, padding: 14, gap: 6 },
  boxTitle: { fontSize: 15, ...font(800) },
  boxText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
  errorListBox: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  errorListTitle: { fontSize: 12, letterSpacing: 0.6, ...font(800) },
  errorRow: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
  errorRowText: { fontSize: 13, lineHeight: 18.85, ...font(600) },
  ofertyGrid: { gap: 8, marginTop: 4 },
  ofertaCard: {
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ofertaEtykieta: { fontSize: 13, ...font(700) },
  ofertaDetails: { fontSize: 12, flex: 1, marginLeft: 10, ...font(400) },
  ofertaBadge: { fontSize: 12, ...font(700) },
  replaced: {
    borderRadius: 16,
    padding: 14,
    fontSize: 14,
    lineHeight: 20.3,
    overflow: 'hidden',
    ...font(700),
  },
  footer: { paddingTop: 12, paddingHorizontal: 20, paddingBottom: 12, borderTopWidth: 1 },
  footerInner: { gap: 8 },
});
