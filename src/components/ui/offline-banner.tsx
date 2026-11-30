import { StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { font, Radius, Spacing, type ThemeColor, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface OfflineBannerTokens {
  containerBg: ThemeColor;
  iconFg: ThemeColor;
  titleColor: ThemeColor;
  messageColor: ThemeColor;
}

export interface OfflineBannerProps {
  title?: string;
  storedAt?: Date | string | null;
  message?: string;
  icon?: IconName;
}

export const DEFAULT_OFFLINE_TITLE = 'Jesteś offline';
export const DEFAULT_OFFLINE_MESSAGE = 'Pokazujemy zapisane dane z urządzenia.';
export const DEFAULT_OFFLINE_ICON: IconName = 'wifioff';

export const OFFLINE_BANNER_TOKENS: OfflineBannerTokens = {
  containerBg: 'warningSoft',
  iconFg: 'warning',
  titleColor: 'warning',
  messageColor: 'text',
};

/** Resolves a trimmed offline banner title or falls back to `"Jesteś offline"`. */
export function resolveOfflineTitle(title?: string): string {
  const trimmed = title?.trim();
  return trimmed ? trimmed : DEFAULT_OFFLINE_TITLE;
}

/** Formats a stored-data timestamp into Polish `D.MM, H:MM`, or `undefined` if missing/invalid. */
export function formatOfflineTimestamp(storedAt?: Date | string | null): string | undefined {
  if (storedAt == null) {
    return undefined;
  }

  let date: Date;
  if (typeof storedAt === 'string') {
    const trimmed = storedAt.trim();
    if (!trimmed) {
      return undefined;
    }
    date = new Date(trimmed);
  } else {
    date = storedAt;
  }

  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  const day = date.getDate();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month}, ${hours}:${minutes}`;
}

/** Resolves banner body copy from custom `message`, `storedAt` timestamp, or default fallback. */
export function resolveOfflineMessage(options: {
  message?: string;
  storedAt?: Date | string | null;
}): string {
  const customMessage = options.message?.trim();
  if (customMessage) {
    return customMessage;
  }

  const formatted = formatOfflineTimestamp(options.storedAt);
  if (formatted) {
    return `Pokazujemy zapisane dane z ${formatted}.`;
  }

  return DEFAULT_OFFLINE_MESSAGE;
}

/** Resolves theme token keys for `OfflineBanner`. */
export function resolveOfflineBannerTokens(): OfflineBannerTokens {
  return OFFLINE_BANNER_TOKENS;
}

/** Shared offline banner matching Figma "Stany" frames `6:3065` and `6:3458`. */
export function OfflineBanner({
  title,
  storedAt,
  message,
  icon = DEFAULT_OFFLINE_ICON,
}: OfflineBannerProps) {
  const theme = useTheme();
  const tokens = resolveOfflineBannerTokens();
  const resolvedTitle = resolveOfflineTitle(title);
  const resolvedMessage = resolveOfflineMessage({ message, storedAt });

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.container, { backgroundColor: theme[tokens.containerBg] }]}>
      <View style={styles.row}>
        <View
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={styles.iconWrap}>
          <Icon name={icon} size={20} color={theme[tokens.iconFg]} strokeWidth={1.9} />
        </View>

        <View style={styles.content}>
          <Text style={[styles.title, { color: theme[tokens.titleColor] }]}>{resolvedTitle}</Text>
          <Text style={[Type.small, { color: theme[tokens.messageColor] }]}>{resolvedMessage}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.lg,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  iconWrap: {
    paddingTop: 1,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.xs,
  },
  title: {
    fontSize: 14,
    lineHeight: 20,
    ...font(700),
  },
});
