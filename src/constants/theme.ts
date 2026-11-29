/**
 * App color, typography, and spacing tokens for light and dark modes.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0D1B2E',
    background: '#F3F5F9',
    backgroundElement: '#E9EEF5',
    backgroundSelected: '#E1E9F4',
    textSecondary: '#4B5869',
    textMuted: '#4B5869',
    surface: '#FFFFFF',
    unreadSurface: '#F7FAFE',
    border: '#D6DDE7',
    borderDashed: '#D6DDE7',
    primary: '#003571',
    primarySoft: '#E1E9F4',
    primaryText: '#FFFFFF',
    primaryInk: '#003571',
    nav: '#FFFFFF',
    heroCard: '#003571',
    heroText: '#FFFFFF',
    heroTextMuted: 'rgba(255, 255, 255, 0.86)',
    heroButtonBg: '#FFFFFF',
    heroButtonText: '#003571',
    heroLogoBg: 'rgba(255, 255, 255, 0.14)',
    heroBanner: 'rgba(255, 255, 255, 0.16)',
    heroProgressTrack: 'rgba(255, 255, 255, 0.20)',
    badgeText: '#FFFFFF',
    backdrop: 'rgba(5, 12, 24, 0.45)',
    switchTrackOff: '#8C97A8',
    switchThumb: '#FFFFFF',
    success: '#056839',
    successSoft: '#DDF3E6',
    danger: '#B42318',
    dangerSoft: '#FDE6E4',
    warning: '#9A4A06',
    warningSoft: '#FDEBD7',
    onWarning: '#FFFFFF',
    skeleton: '#E3E8EF',
    weekColumn: '#FFFFFF',
    shadow: 'rgba(13, 27, 46, 0.12)',
    dotNotice: '#9A4A06',
    badgeRed: '#B42318',
    lectureBg: '#E1E9F4',
    lectureText: '#003571',
    labBg: '#FDEBD7',
    labText: '#8A4206',
    exerciseBg: '#DDF1EF',
    exerciseText: '#0B5C55',
    projectBg: '#EEE6F8',
    projectText: '#5B2C91',
    languageBg: '#FBE4EF',
    languageText: '#8C1D52',
    noticeBg: '#FDEBD7',
    noticeText: '#9A4A06',
  },
  dark: {
    text: '#E9EEF6',
    background: '#0A111E',
    backgroundElement: '#1B2639',
    backgroundSelected: '#1A2E4D',
    textSecondary: '#A6B2C4',
    textMuted: '#A6B2C4',
    surface: '#131C2C',
    unreadSurface: '#16233A',
    border: '#2A3750',
    borderDashed: '#2A3750',
    primary: '#8DB8EC',
    primarySoft: '#1A2E4D',
    primaryText: '#061630',
    primaryInk: '#A9CBF3',
    nav: '#101827',
    heroCard: '#0F2547',
    heroText: '#FFFFFF',
    heroTextMuted: 'rgba(255, 255, 255, 0.86)',
    heroButtonBg: '#FFFFFF',
    heroButtonText: '#003571',
    heroLogoBg: 'rgba(255, 255, 255, 0.14)',
    heroBanner: 'rgba(255, 255, 255, 0.16)',
    heroProgressTrack: 'rgba(255, 255, 255, 0.20)',
    badgeText: '#FFFFFF',
    backdrop: 'rgba(5, 12, 24, 0.45)',
    switchTrackOff: '#4B5869',
    switchThumb: '#FFFFFF',
    success: '#6CD39A',
    successSoft: '#123222',
    danger: '#F59088',
    dangerSoft: '#3D1A18',
    warning: '#F4A762',
    warningSoft: '#3A2614',
    onWarning: '#1E1206',
    skeleton: '#223049',
    weekColumn: '#111A29',
    shadow: 'transparent',
    dotNotice: '#F4A762',
    badgeRed: '#F59088',
    lectureBg: '#1A2E4D',
    lectureText: '#A9CBF3',
    labBg: '#3A2614',
    labText: '#F4B57A',
    exerciseBg: '#12332F',
    exerciseText: '#7FD8CB',
    projectBg: '#2B1F40',
    projectText: '#C9AEF0',
    languageBg: '#3A1A2A',
    languageText: '#F2A2C6',
    noticeBg: '#3A2614',
    noticeText: '#F4A762',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Class types used in PK timetables (Elementy UI · "Typ zajęć"). */
export type ClassKindAll = 'lecture' | 'exercise' | 'lab' | 'project' | 'language';

export const ClassKindColors: Record<ClassKindAll, { bg: ThemeColor; text: ThemeColor }> = {
  lecture: { bg: 'lectureBg', text: 'lectureText' },
  exercise: { bg: 'exerciseBg', text: 'exerciseText' },
  lab: { bg: 'labBg', text: 'labText' },
  project: { bg: 'projectBg', text: 'projectText' },
  language: { bg: 'languageBg', text: 'languageText' },
};

/** Badge labels as printed in PK timetables. */
export const ClassKindLabels: Record<ClassKindAll, string> = {
  lecture: 'WYK',
  exercise: 'ĆW',
  lab: 'LAB',
  project: 'PROJ',
  language: 'LEK',
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'Inter_400Regular',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'Inter_400Regular',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'Inter_400Regular',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

/** Inter weights loaded in the root layout (Elementy UI · typography). */
export const InterFamily = {
  400: 'Inter_400Regular',
  500: 'Inter_500Medium',
  600: 'Inter_600SemiBold',
  700: 'Inter_700Bold',
  800: 'Inter_800ExtraBold',
} as const;

export type FontWeightStep = keyof typeof InterFamily;

/** Inter needs one family per weight on Android, so weight goes through the family name. */
export function font(weight: FontWeightStep): { fontFamily: string } {
  return { fontFamily: InterFamily[weight] };
}

/** Type scale from Figma "Elementy UI" (sizes in dp, same as the 390 px prototype). */
export const Type = {
  h1: { fontSize: 28, ...font(800), letterSpacing: -0.56 },
  h2: { fontSize: 22, ...font(800), letterSpacing: -0.22 },
  h3: { fontSize: 19, ...font(800) },
  large: { fontSize: 15, lineHeight: 21.75, ...font(400) },
  body: { fontSize: 14, ...font(400) },
  small: { fontSize: 13, lineHeight: 18.85, ...font(400) },
  caption: { fontSize: 12, ...font(600) },
  button: { fontSize: 16, ...font(700) },
  tab: { fontSize: 13, ...font(700) },
  badge: { fontSize: 11, ...font(800), letterSpacing: 0.44 },
  nav: { fontSize: 11, ...font(600) },
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const Radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 14,
  xl: 16,
  xxl: 18,
  card: 20,
  sheet: 24,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
