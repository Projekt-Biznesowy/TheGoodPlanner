import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GroupMessageForm } from '@/components/group-message-form';
import { ScreenHeader } from '@/components/ui';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Lecturer group message screen (Figma "Prowadzący · Komunikat do grupy", SCRUM-69). */
export default function LecturerMessageScreen() {
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.headerWrap}>
        <ScreenHeader eyebrow="Prowadząca · bez zmian w planie" title="Komunikat do grupy" />
      </View>
      <GroupMessageForm
        variant="lecturer"
        onOpenChangeNotice={() => router.push('/lecturer/change')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
});
