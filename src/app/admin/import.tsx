import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackHeader, Button } from '@/components/ui';
import { font, MaxContentWidth } from '@/constants/theme';
import { classifyPickedFile, formatFileSize } from '@/data/import-file';
import { useTheme } from '@/hooks/use-theme';

type Step = 'wybor' | 'sprawdzanie' | 'wynik';

interface PickedFile {
  name: string;
  size: string;
  kind: 'xlsx' | 'unsupported';
  extension: string;
}

const CHECK_DELAY_MS = 1600;

/** Semester plan import from AdminImport.dc.html (Figma "Administrator · Import XLSX"). Nothing is uploaded yet. */
export default function PlanImportScreen() {
  const theme = useTheme();
  const [step, setStep] = useState<Step>('wybor');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [replaced, setReplaced] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
  }, []);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

  /** A pending "sprawdzanie" timer must not jump back to the result of a file the admin already changed. */
  const stopCheck = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const changeFile = () => {
    stopCheck();
    setStep('wybor');
  };

  const pick = async () => {
    stopCheck();
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false, multiple: false });
    if (result.canceled || result.assets.length === 0) {
      return;
    }
    const asset = result.assets[0];
    const extension = asset.name.includes('.') ? asset.name.split('.').pop()!.toUpperCase() : '?';
    setFile({ name: asset.name, size: formatFileSize(asset.size), kind: classifyPickedFile(asset.name), extension });
    setReplaced(false);
    setStep('sprawdzanie');
    timer.current = setTimeout(() => setStep('wynik'), CHECK_DELAY_MS);
  };

  const ok = file?.kind === 'xlsx';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Import planu semestru"
          subtitle="Tylko plik XLSX w formacie PK"
          backLabel="Wróć do panelu"
          onBack={back}
        />
      </View>

      <ScrollView contentContainerStyle={styles.main}>
        {step === 'wybor' ? (
          <View style={styles.gap12}>
            <Pressable
              accessibilityRole="button"
              onPress={pick}
              style={[styles.drop, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Text style={[styles.dropBadge, { backgroundColor: theme.successSoft, color: theme.success }]}>XLSX</Text>
              <Text style={[styles.dropTitle, { color: theme.text }]}>Wybierz plik z planem semestru</Text>
              <Text style={[styles.dropText, { color: theme.textSecondary }]}>
                Plik XLSX w formacie PK. Inne formaty (PDF, XLS, CSV) nie są obsługiwane.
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

        {step !== 'wybor' && file ? (
          <View style={[styles.fileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text
              style={[
                styles.fileBadge,
                ok
                  ? { backgroundColor: theme.successSoft, color: theme.success }
                  : { backgroundColor: theme.dangerSoft, color: theme.danger },
              ]}>
              {ok ? 'XLSX' : file.extension}
            </Text>
            <View style={styles.fileTexts}>
              <Text numberOfLines={1} style={[styles.fileName, { color: theme.text }]}>
                {file.name}
              </Text>
              <Text style={[styles.fileMeta, { color: theme.textSecondary }]}>
                {ok ? `${file.size} · 1 284 wiersze` : file.size}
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

        {step === 'sprawdzanie' ? (
          <View style={styles.gap10}>
            <View
              accessibilityLiveRegion="polite"
              style={[styles.checking, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.checkingHead}>
                <ActivityIndicator size="small" color={theme.primaryInk} />
                <Text style={[styles.checkingTitle, { color: theme.text }]}>Parser sprawdza plik</Text>
              </View>
              <View style={[styles.progress, { backgroundColor: theme.backgroundElement }]}>
                <View style={[styles.progressFill, { backgroundColor: theme.primary }]} />
              </View>
              <Text style={[styles.small13, { color: theme.textSecondary }]}>
                642 z 1 284 wierszy · zajęcia, grupy, sale i prowadzący
              </Text>
            </View>
            <Text style={[styles.small13, { color: theme.textSecondary }]}>
              Obecny plan działa bez zmian, dopóki go nie zastąpisz. Możesz zamknąć ten ekran: wynik sprawdzenia
              przyjdzie w powiadomieniu.
            </Text>
          </View>
        ) : null}

        {step === 'wynik' && ok ? (
          <>
            <View style={styles.tiles}>
              {[
                { value: '1 284', label: 'poprawnych' },
                { value: '0', label: 'błędów', color: theme.success },
                { value: '46', label: 'grup' },
              ].map((tile) => (
                <View key={tile.label} style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.tileValue, { color: tile.color ?? theme.text }]}>{tile.value}</Text>
                  <Text style={[styles.tileLabel, { color: theme.textSecondary }]}>{tile.label}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.box, { backgroundColor: theme.successSoft }]}>
              <Text style={[styles.boxTitle, { color: theme.success }]}>Plik jest poprawny</Text>
              <Text style={[styles.boxText, { color: theme.text }]}>
                Parser przypisze grupy automatycznie. Wybory grup studentów i decyzje starostów zostaną zachowane.
              </Text>
            </View>
            {replaced ? (
              <Text style={[styles.replaced, { backgroundColor: theme.primarySoft, color: theme.primaryInk }]}>
                Plan semestru zastąpiony. Aplikacje studentów dostały sygnał „plan zmieniony”.
              </Text>
            ) : null}
          </>
        ) : null}

        {step === 'wynik' && !ok ? (
          <View style={[styles.box, { backgroundColor: theme.dangerSoft }]}>
            <Text style={[styles.boxTitle, { color: theme.danger }]}>Nieobsługiwany format pliku</Text>
            <Text style={[styles.boxText, { color: theme.text }]}>
              Wgraj plik XLSX w formacie PK. Inne formaty (PDF, XLS, CSV) nie są obsługiwane.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <View style={[styles.shellWidth, styles.footerInner]}>
          {step === 'wybor' ? <Button label="Wybierz plik XLSX" onPress={pick} /> : null}
          {step === 'sprawdzanie' ? <Button label="Sprawdzanie pliku…" disabled /> : null}
          {step === 'wynik' && ok && !replaced ? (
            <Button label="Zastąp plan semestru" onPress={() => setReplaced(true)} />
          ) : null}
          {step === 'wynik' && ok && replaced ? <Button label="Wróć do panelu" variant="secondary" onPress={back} /> : null}
          {step === 'wynik' && !ok ? <Button label="Wybierz inny plik" onPress={pick} /> : null}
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
    width: 56,
    height: 56,
    borderRadius: 16,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 56,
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
    width: 44,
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
  progressFill: { width: '50%', height: 8, borderRadius: 4 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 10, gap: 2 },
  tileValue: { fontSize: 20, ...font(800) },
  tileLabel: { fontSize: 12, ...font(400) },
  box: { borderRadius: 16, padding: 14, gap: 6 },
  boxTitle: { fontSize: 15, ...font(800) },
  boxText: { fontSize: 14, lineHeight: 20.3, ...font(400) },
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
