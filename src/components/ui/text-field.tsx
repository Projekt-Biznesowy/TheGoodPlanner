import { StyleSheet, Text, TextInput, type TextInputProps, type TextStyle, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/icon';
import { font, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  hint?: string;
  /** Compact 42px height for inline forms such as role assignment or Teams links. */
  compact?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

/**
 * Text input styled after Figma "Elementy UI · Pola formularza"
 * (48px height, 12px radius, optional label, error message, and multiline support).
 */
export function TextField({
  label,
  error,
  hint,
  compact = false,
  multiline = false,
  containerStyle,
  inputStyle,
  placeholderTextColor,
  ...rest
}: TextFieldProps) {
  const theme = useTheme();

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text> : null}
      <TextInput
        multiline={multiline}
        placeholderTextColor={placeholderTextColor ?? theme.textSecondary}
        style={[
          styles.input,
          compact ? styles.compact : styles.regular,
          multiline && styles.multiline,
          {
            borderColor: error ? theme.danger : theme.border,
            backgroundColor: theme.surface,
            color: theme.text,
          },
          inputStyle,
        ]}
        {...rest}
      />
      {error ? (
        <View style={styles.errorRow}>
          <Icon name="alert" size={14} color={theme.danger} />
          <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    ...font(700),
  },
  input: {
    borderWidth: 1,
    ...font(400),
  },
  regular: {
    height: 48,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  compact: {
    height: 42,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
  multiline: {
    height: undefined,
    minHeight: 68,
    paddingVertical: Spacing.md,
    lineHeight: 21.75,
    textAlignVertical: 'top',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorText: {
    flexShrink: 1,
    fontSize: 12,
    ...font(600),
  },
  hint: {
    fontSize: 12,
    ...font(400),
  },
});
