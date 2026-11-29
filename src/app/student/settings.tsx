import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingsScreen } from '@/components/settings-screen';
import { STUDENT_SETTINGS } from '@/data/settings';
import { useTheme } from '@/hooks/use-theme';

/** Student settings (Figma "Ustawienia"); the starosta sees the same screen. */
export default function StudentSettingsScreen() {
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <SettingsScreen variant={STUDENT_SETTINGS} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
