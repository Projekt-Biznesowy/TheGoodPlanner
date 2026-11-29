import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type LoadingStateVariant = 'schedule' | 'cards';

export interface LoadingStateProps {
  label?: string;
  count?: number;
  variant?: LoadingStateVariant;
  hint?: string;
}

export interface SkeletonRowSpec {
  index: number;
  titleWidthPercent: number;
  metaWidthPercent: number;
}

export const DEFAULT_LOADING_LABEL = 'Ładowanie…';
export const DEFAULT_SKELETON_COUNT = 4;
export const MIN_SKELETON_COUNT = 1;
export const MAX_SKELETON_COUNT = 8;

const SKELETON_ROW_PRESETS: readonly Omit<SkeletonRowSpec, 'index'>[] = [
  { titleWidthPercent: 68, metaWidthPercent: 52 },
  { titleWidthPercent: 56, metaWidthPercent: 44 },
  { titleWidthPercent: 74, metaWidthPercent: 60 },
  { titleWidthPercent: 62, metaWidthPercent: 48 },
];

/** Clamps skeleton row count into `[MIN_SKELETON_COUNT, MAX_SKELETON_COUNT]`. */
export function clampSkeletonCount(count?: number): number {
  if (count === undefined || !Number.isFinite(count)) {
    return DEFAULT_SKELETON_COUNT;
  }

  return Math.min(MAX_SKELETON_COUNT, Math.max(MIN_SKELETON_COUNT, Math.round(count)));
}

/** Resolves a trimmed status label or falls back to the default Polish copy. */
export function resolveLoadingLabel(label?: string): string {
  const trimmed = label?.trim();
  return trimmed ? trimmed : DEFAULT_LOADING_LABEL;
}

/** Resolves an optional trimmed footer hint, returning `undefined` when blank. */
export function resolveLoadingHint(hint?: string): string | undefined {
  const trimmed = hint?.trim();
  return trimmed ? trimmed : undefined;
}

/** Builds deterministic skeleton row width specs for `LoadingState`. */
export function buildSkeletonRows(count?: number): SkeletonRowSpec[] {
  const total = clampSkeletonCount(count);
  return Array.from({ length: total }, (_, index) => {
    const preset = SKELETON_ROW_PRESETS[index % SKELETON_ROW_PRESETS.length];
    return {
      index,
      titleWidthPercent: preset.titleWidthPercent,
      metaWidthPercent: preset.metaWidthPercent,
    };
  });
}

/** Shared skeleton loading view matching Figma "Stany · Plan się pobiera". */
export function LoadingState({
  label,
  count,
  variant = 'schedule',
  hint,
}: LoadingStateProps) {
  const theme = useTheme();
  const resolvedLabel = resolveLoadingLabel(label);
  const resolvedHint = resolveLoadingHint(hint);
  const rows = buildSkeletonRows(count);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      accessibilityLabel={resolvedLabel}
      accessibilityLiveRegion="polite"
      style={styles.container}>
      <View style={styles.statusRow}>
        <ActivityIndicator size="small" color={theme.primary} />
        <Text style={[Type.small, { color: theme.textSecondary }]}>{resolvedLabel}</Text>
      </View>

      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={styles.list}>
        {rows.map((row) =>
          variant === 'schedule' ? (
            <View key={row.index} style={styles.scheduleRow}>
              <View style={styles.timeColumn}>
                <View style={[styles.timeStartBar, { backgroundColor: theme.skeleton }]} />
                <View style={[styles.timeEndBar, { backgroundColor: theme.skeleton }]} />
              </View>
              <View
                style={[
                  styles.card,
                  styles.scheduleCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.badgeBar, { backgroundColor: theme.skeleton }]} />
                  <View style={styles.titleTrack}>
                    <View
                      style={[
                        styles.titleBar,
                        { width: `${row.titleWidthPercent}%`, backgroundColor: theme.skeleton },
                      ]}
                    />
                  </View>
                </View>
                <View
                  style={[
                    styles.metaBar,
                    { width: `${row.metaWidthPercent}%`, backgroundColor: theme.skeleton },
                  ]}
                />
              </View>
            </View>
          ) : (
            <View
              key={row.index}
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.tagBar, { backgroundColor: theme.skeleton }]} />
              <View
                style={[
                  styles.titleBar,
                  { width: `${row.titleWidthPercent}%`, backgroundColor: theme.skeleton },
                ]}
              />
              <View
                style={[
                  styles.metaBar,
                  { width: `${row.metaWidthPercent}%`, backgroundColor: theme.skeleton },
                ]}
              />
            </View>
          ),
        )}
      </View>

      {resolvedHint ? (
        <Text style={[Type.caption, styles.hint, { color: theme.textSecondary }]}>{resolvedHint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  list: {
    gap: Spacing.md,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  timeColumn: {
    width: 46,
    paddingTop: Spacing.md,
    gap: 6,
  },
  timeStartBar: {
    width: 38,
    height: 14,
    borderRadius: Radius.xs,
  },
  timeEndBar: {
    width: 30,
    height: 11,
    borderRadius: Radius.xs,
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 14,
    gap: Spacing.sm,
  },
  scheduleCard: {
    flex: 1,
    minWidth: 0,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  badgeBar: {
    width: 42,
    height: 20,
    borderRadius: Radius.sm,
  },
  tagBar: {
    width: 64,
    height: 18,
    borderRadius: Radius.sm,
  },
  titleTrack: {
    flex: 1,
    minWidth: 0,
  },
  titleBar: {
    height: 15,
    borderRadius: Radius.xs,
  },
  metaBar: {
    height: 12,
    borderRadius: Radius.xs,
  },
  hint: {
    textAlign: 'center',
    paddingTop: Spacing.xs,
  },
});
