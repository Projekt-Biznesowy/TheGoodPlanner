import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { font, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface BackHeaderProps {
  title: string;
  subtitle: string;
  backLabel: string;
  onBack: () => void;
}

/** Header with a back arrow from the prototype sub-screens (ProwadzacyZmiana, AdminImport). */
export function BackHeader({ title, subtitle, backLabel, onBack }: BackHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}>
        <Icon name="left" size={22} color={theme.text} strokeWidth={2} />
      </Pressable>
      <View style={styles.texts}>
        <Text style={[Type.h2, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 12,
    ...font(400),
  },
});
