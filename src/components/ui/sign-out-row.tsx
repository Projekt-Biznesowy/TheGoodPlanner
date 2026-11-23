import { Pressable, StyleSheet, Text, View } from 'react-native';

import { font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/state/session';

/** "Wyloguj się" row from the prototype account card (StudentKonto). */
export function SignOutRow() {
  const theme = useTheme();
  const { signOut } = useSession();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable accessibilityRole="button" onPress={() => void signOut()} style={styles.row}>
        <Text style={[styles.label, { color: theme.text }]}>Wyloguj się</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    minHeight: 52,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    ...font(600),
  },
});
