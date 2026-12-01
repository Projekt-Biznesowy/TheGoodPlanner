import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingsScreen } from '@/components/settings-screen';
import { LECTURER_SETTINGS } from '@/data/settings';
import { useTheme } from '@/hooks/use-theme';

/** Lecturer settings (Figma "Prowadzący · Ustawienia", SCRUM-71). */
export default function LecturerSettingsScreen() {
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <SettingsScreen variant={LECTURER_SETTINGS} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
