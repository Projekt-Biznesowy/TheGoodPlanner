/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useResolvedColorScheme } from '@/state/theme-preference';

export function useTheme() {
  const scheme = useResolvedColorScheme();

  return Colors[scheme];
}
