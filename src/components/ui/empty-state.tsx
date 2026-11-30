import { StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Button, type ButtonVariant } from '@/components/ui/button';
import { font, Radius, Spacing, type ThemeColor, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type EmptyStateTone = 'primary' | 'neutral' | 'warning' | 'danger' | 'success';

export interface EmptyStateToneTokens {
  background: ThemeColor;
  foreground: ThemeColor;
}

export interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: IconName;
  tone?: EmptyStateTone;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: ButtonVariant;
  actionIcon?: IconName;
  actionDisabled?: boolean;
  actionLoading?: boolean;
  hint?: string;
}

export const DEFAULT_EMPTY_TITLE = 'Brak danych';
export const DEFAULT_EMPTY_ICON: IconName = 'inbox';

export const EMPTY_STATE_TONE_TOKENS: Record<EmptyStateTone, EmptyStateToneTokens> = {
  primary: { background: 'primarySoft', foreground: 'primaryInk' },
  neutral: { background: 'backgroundElement', foreground: 'textSecondary' },
  warning: { background: 'warningSoft', foreground: 'warning' },
  danger: { background: 'dangerSoft', foreground: 'danger' },
  success: { background: 'successSoft', foreground: 'success' },
};

/** Resolves a trimmed title or falls back to the default Polish copy. */
export function resolveEmptyTitle(title?: string): string {
  const trimmed = title?.trim();
  return trimmed ? trimmed : DEFAULT_EMPTY_TITLE;
}

/** Resolves optional trimmed copy, returning `undefined` when missing or blank. */
export function resolveOptionalText(text?: string): string | undefined {
  const trimmed = text?.trim();
  return trimmed ? trimmed : undefined;
}

/** Resolves an optional CTA button descriptor when both label and handler are present. */
export function resolveEmptyAction(
  actionLabel?: string,
  onAction?: () => void,
): { label: string; onPress: () => void } | undefined {
  const label = resolveOptionalText(actionLabel);
  if (!label || !onAction) {
    return undefined;
  }

  return { label, onPress: onAction };
}

/** Resolves theme token keys for an `EmptyState` icon circle tone. */
export function resolveEmptyStateTone(tone: EmptyStateTone = 'primary'): EmptyStateToneTokens {
  return EMPTY_STATE_TONE_TOKENS[tone];
}

/** Shared centered empty state view matching Figma "Stany" frame `6:2994`. */
export function EmptyState({
  title,
  description,
  icon = DEFAULT_EMPTY_ICON,
  tone = 'primary',
  actionLabel,
  onAction,
  actionVariant = 'primary',
  actionIcon,
  actionDisabled = false,
  actionLoading = false,
  hint,
}: EmptyStateProps) {
  const theme = useTheme();
  const resolvedTitle = resolveEmptyTitle(title);
  const resolvedDescription = resolveOptionalText(description);
  const resolvedHint = resolveOptionalText(hint);
  const resolvedAction = resolveEmptyAction(actionLabel, onAction);
  const toneTokens = resolveEmptyStateTone(tone);

  return (
    <View style={styles.container}>
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[styles.iconCircle, { backgroundColor: theme[toneTokens.background] }]}>
        <Icon name={icon} size={28} color={theme[toneTokens.foreground]} />
      </View>

      <Text style={[styles.title, { color: theme.text }]}>{resolvedTitle}</Text>

      {resolvedDescription ? (
        <Text style={[Type.body, styles.description, { color: theme.textSecondary }]}>
          {resolvedDescription}
        </Text>
      ) : null}

      {resolvedAction ? (
        <View style={styles.actionWrap}>
          <Button
            label={resolvedAction.label}
            onPress={resolvedAction.onPress}
            variant={actionVariant}
            icon={actionIcon}
            disabled={actionDisabled}
            loading={actionLoading}
          />
        </View>
      ) : null}

      {resolvedHint ? (
        <Text style={[Type.caption, styles.hint, { color: theme.textSecondary }]}>
          {resolvedHint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 360,
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    ...font(800),
    textAlign: 'center',
  },
  description: {
    lineHeight: 21,
    textAlign: 'center',
  },
  actionWrap: {
    alignSelf: 'stretch',
    marginTop: Spacing.sm,
  },
  hint: {
    textAlign: 'center',
    lineHeight: 18,
    marginTop: Spacing.xs,
  },
});
