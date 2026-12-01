import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GroupMessageForm } from '@/components/group-message-form';
import { BackHeader } from '@/components/ui';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/state/session';

/** Starosta group message screen (Figma "Starosta · Komunikat do grupy", SCRUM-74). */
export default function StarostaMessageScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const deanGroup = user?.groups?.deanGroup ?? 'GL1';

  const backToStarosta = () => (router.canGoBack() ? router.back() : router.replace('/starosta'));

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={styles.shellWidth}>
        <BackHeader
          title="Komunikat do grupy"
          subtitle={`Starosta ${deanGroup}`}
          backLabel="Wróć do panelu starosty"
          onBack={backToStarosta}
        />
      </View>
      <GroupMessageForm variant="starosta" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  shellWidth: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
