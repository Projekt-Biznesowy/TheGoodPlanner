import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'soft';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  height?: number;
  fontSize?: number;
  radius?: number;
}

/** Buttons from Figma "Elementy UI · Przyciski": Główny, Drugorzędny, Odwołaj, Zablokowany, with icon. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  height = 52,
  fontSize = 16,
  radius = 14,
}: ButtonProps) {
  const theme = useTheme();
  const blocked = disabled || loading;

  const colors = disabled
    ? { bg: theme.backgroundElement, fg: theme.textSecondary, border: 'transparent' }
    : {
        primary: { bg: theme.primary, fg: theme.primaryText, border: 'transparent' },
        secondary: { bg: theme.surface, fg: theme.text, border: theme.border },
        danger: { bg: theme.danger, fg: theme.primaryText, border: 'transparent' },
        soft: { bg: theme.primarySoft, fg: theme.primaryInk, border: 'transparent' },
      }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { minHeight: height, borderRadius: radius, backgroundColor: colors.bg, borderColor: colors.border },
        pressed && !blocked && styles.pressed,
      ]}>
      <View style={styles.content}>
        {loading ? <ActivityIndicator size="small" color={colors.fg} /> : null}
        {icon && !loading ? <Icon name={icon} size={18} color={colors.fg} /> : null}
        <Text numberOfLines={2} style={[styles.label, { color: colors.fg, fontSize }]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'stretch',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
    ...font(700),
  },
  pressed: {
    opacity: 0.85,
  },
});
