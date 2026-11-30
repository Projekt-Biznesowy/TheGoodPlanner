import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { EmptyState } from '@/components/ui/empty-state';
import { font, Radius, Spacing, type ThemeColor, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ErrorStateVariant = 'banner' | 'screen';

export interface ErrorBannerTokens {
  containerBg: ThemeColor;
  iconFg: ThemeColor;
  titleColor: ThemeColor;
  descriptionColor: ThemeColor;
  retryBg: ThemeColor;
  retryFg: ThemeColor;
  retryBorder: ThemeColor;
}

export interface ErrorStateProps {
  title?: string;
  description?: string;
  variant?: ErrorStateVariant;
  icon?: IconName;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  hint?: string;
}

export const DEFAULT_ERROR_TITLE = 'Nie udało się załadować danych';
export const DEFAULT_ERROR_RETRY_LABEL = 'Spróbuj ponownie';
export const DEFAULT_ERROR_ICON: IconName = 'alert';

export const ERROR_BANNER_TOKENS: ErrorBannerTokens = {
  containerBg: 'dangerSoft',
  iconFg: 'danger',
  titleColor: 'danger',
  descriptionColor: 'text',
  retryBg: 'surface',
  retryFg: 'danger',
  retryBorder: 'danger',
};

/** Resolves a trimmed error title or falls back to the default Polish copy. */
export function resolveErrorTitle(title?: string): string {
  const trimmed = title?.trim();
  return trimmed ? trimmed : DEFAULT_ERROR_TITLE;
}

/** Resolves optional trimmed copy, returning `undefined` when missing or blank. */
export function resolveErrorText(text?: string): string | undefined {
  const trimmed = text?.trim();
  return trimmed ? trimmed : undefined;
}

/** Resolves a trimmed retry label or falls back to `"Spróbuj ponownie"`. */
export function resolveErrorRetryLabel(retryLabel?: string): string {
  const trimmed = retryLabel?.trim();
  return trimmed ? trimmed : DEFAULT_ERROR_RETRY_LABEL;
}

/** Wraps `onRetry` to ignore duplicate presses while `retrying` is active. */
export function createRetryPressHandler(
  onRetry?: () => void,
  retrying = false,
): (() => void) | undefined {
  if (!onRetry) {
    return undefined;
  }

  return () => {
    if (!retrying) {
      onRetry();
    }
  };
}

/** Resolves theme token keys for the inline `ErrorState` banner. */
export function resolveErrorBannerTokens(): ErrorBannerTokens {
  return ERROR_BANNER_TOKENS;
}

/** Shared error state supporting inline banner (`6:3260`) and centered screen (`6:2994`) layouts. */
export function ErrorState({
  title,
  description,
  variant = 'banner',
  icon = DEFAULT_ERROR_ICON,
  onRetry,
  retryLabel,
  retrying = false,
  hint,
}: ErrorStateProps) {
  const theme = useTheme();
  const resolvedTitle = resolveErrorTitle(title);
  const resolvedDescription = resolveErrorText(description);
  const resolvedHint = resolveErrorText(hint);
  const resolvedRetryLabel = resolveErrorRetryLabel(retryLabel);
  const retryHandler = createRetryPressHandler(onRetry, retrying);

  if (variant === 'screen') {
    return (
      <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
        <EmptyState
          title={resolvedTitle}
          description={resolvedDescription}
          icon={icon}
          tone="danger"
          actionLabel={retryHandler ? resolvedRetryLabel : undefined}
          onAction={retryHandler}
          actionVariant="primary"
          actionLoading={retrying}
          hint={resolvedHint}
        />
      </View>
    );
  }

  const tokens = resolveErrorBannerTokens();

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[styles.bannerContainer, { backgroundColor: theme[tokens.containerBg] }]}>
      <View style={styles.bannerRow}>
        <View
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={styles.bannerIconWrap}>
          <Icon name={icon} size={20} color={theme[tokens.iconFg]} strokeWidth={1.9} />
        </View>

        <View style={styles.bannerContent}>
          <Text style={[styles.bannerTitle, { color: theme[tokens.titleColor] }]}>
            {resolvedTitle}
          </Text>

          {resolvedDescription ? (
            <Text style={[Type.small, { color: theme[tokens.descriptionColor] }]}>
              {resolvedDescription}
            </Text>
          ) : null}

          {resolvedHint ? (
            <Text style={[Type.caption, { color: theme.textSecondary }]}>{resolvedHint}</Text>
          ) : null}

          {retryHandler ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={resolvedRetryLabel}
              accessibilityState={{ disabled: retrying, busy: retrying }}
              disabled={retrying}
              onPress={retryHandler}
              style={({ pressed }) => [
                styles.bannerRetryButton,
                {
                  backgroundColor: theme[tokens.retryBg],
                  borderColor: theme[tokens.retryBorder],
                },
                (pressed || retrying) && styles.pressed,
              ]}>
              {retrying ? <ActivityIndicator size="small" color={theme[tokens.retryFg]} /> : null}
              <Text style={[styles.bannerRetryLabel, { color: theme[tokens.retryFg] }]}>
                {resolvedRetryLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerContainer: {
    borderRadius: Radius.lg,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  bannerIconWrap: {
    paddingTop: 1,
  },
  bannerContent: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.xs,
  },
  bannerTitle: {
    fontSize: 14,
    lineHeight: 20,
    ...font(700),
  },
  bannerRetryButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing.sm,
    minHeight: 40,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  bannerRetryLabel: {
    fontSize: 13,
    ...font(700),
  },
  pressed: {
    opacity: 0.85,
  },
});
