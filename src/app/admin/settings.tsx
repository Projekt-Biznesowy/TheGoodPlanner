import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingsScreen } from '@/components/settings-screen';
import { ADMIN_SETTINGS } from '@/data/settings';
import { useTheme } from '@/hooks/use-theme';

/** Admin settings (AdminUstawienia.dc.html, SCRUM-77): a stack screen without a tab bar. */
export default function AdminSettingsScreen() {
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <SettingsScreen variant={ADMIN_SETTINGS} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});
