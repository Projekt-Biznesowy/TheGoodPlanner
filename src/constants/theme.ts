/**
 * App color, typography, and spacing tokens for light and dark modes.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F1B33',
    background: '#F4F6FA',
    backgroundElement: '#EAEEF5',
    backgroundSelected: '#DCE8FA',
    textSecondary: '#5F6D82',
    textMuted: '#8391A6',
    surface: '#FFFFFF',
    border: '#E1E6F0',
    borderDashed: '#C4CEDF',
    primary: '#0B2D65',
    primarySoft: '#DCE8FA',
    primaryText: '#FFFFFF',
    heroCard: '#0B2D65',
    heroBanner: 'rgba(255, 255, 255, 0.14)',
    heroProgressTrack: 'rgba(255, 255, 255, 0.24)',
    dotNotice: '#C26B2B',
    badgeRed: '#D93829',
    lectureBg: '#E6EFFD',
    lectureText: '#1D4ED8',
    labBg: '#FDEEE1',
    labText: '#B45309',
    exerciseBg: '#E2F5EE',
    exerciseText: '#0F766E',
    noticeBg: '#FDF0E2',
    noticeText: '#9A4D16',
  },
  dark: {
    text: '#F3F6FC',
    background: '#0E131D',
    backgroundElement: '#1F283A',
    backgroundSelected: '#1F3559',
    textSecondary: '#9CA9BE',
    textMuted: '#758399',
    surface: '#171E2C',
    border: '#29354B',
    borderDashed: '#3A4966',
    primary: '#3B82F6',
    primarySoft: '#1F3559',
    primaryText: '#FFFFFF',
    heroCard: '#123266',
    heroBanner: 'rgba(255, 255, 255, 0.14)',
    heroProgressTrack: 'rgba(255, 255, 255, 0.24)',
    dotNotice: '#F59E0B',
    badgeRed: '#EF4444',
    lectureBg: '#1B2F52',
    lectureText: '#93C5FD',
    labBg: '#3D2914',
    labText: '#FDBA74',
    exerciseBg: '#14362E',
    exerciseText: '#5EEAD4',
    noticeBg: '#3A2715',
    noticeText: '#FCD34D',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
