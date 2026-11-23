import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { font, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface FormErrorProps {
  message: string;
}

/** Red note above a form's button for a request that failed, e.g. no network. */
export function FormError({ message }: FormErrorProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[styles.box, { backgroundColor: theme.dangerSoft }]}>
      <Icon name="alert" size={20} color={theme.danger} strokeWidth={1.8} />
      <Text style={[styles.text, { color: theme.text }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  text: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.85,
    ...font(400),
  },
});
