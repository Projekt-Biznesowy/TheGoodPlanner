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
    border: '#D6DDE7',
    borderDashed: '#D6DDE7',
    primary: '#003571',
    primarySoft: '#E1E9F4',
    primaryText: '#FFFFFF',
    primaryInk: '#003571',
    nav: '#FFFFFF',
    heroCard: '#003571',
    heroBanner: 'rgba(255, 255, 255, 0.14)',
    heroProgressTrack: 'rgba(255, 255, 255, 0.24)',
    success: '#056839',
    successSoft: '#DDF3E6',
    danger: '#B42318',
    dangerSoft: '#FDE6E4',
    warning: '#9A4A06',
    warningSoft: '#FDEBD7',
    onWarning: '#FFFFFF',
    skeleton: '#E3E8EF',
    dotNotice: '#9A4A06',
    badgeRed: '#B42318',
    lectureBg: '#E1E9F4',
    lectureText: '#003571',
    labBg: '#FDEBD7',
    labText: '#8A4206',
    exerciseBg: '#DDF1EF',
    exerciseText: '#0B5C55',
    projBg: '#EEE6F8',
    projText: '#5B2C91',
    lekBg: '#FBE4EF',
    lekText: '#8C1D52',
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
    border: '#2A3750',
    borderDashed: '#2A3750',
    primary: '#8DB8EC',
    primarySoft: '#1A2E4D',
    primaryText: '#061630',
    primaryInk: '#A9CBF3',
    nav: '#101827',
    heroCard: '#0F2547',
    heroBanner: 'rgba(255, 255, 255, 0.14)',
    heroProgressTrack: 'rgba(255, 255, 255, 0.24)',
    success: '#6CD39A',
    successSoft: '#123222',
    danger: '#F59088',
    dangerSoft: '#3D1A18',
    warning: '#F4A762',
    warningSoft: '#3A2614',
    onWarning: '#1E1206',
    skeleton: '#223049',
    dotNotice: '#F4A762',
    badgeRed: '#F59088',
    lectureBg: '#1A2E4D',
    lectureText: '#A9CBF3',
    labBg: '#3A2614',
    labText: '#F4B57A',
    exerciseBg: '#12332F',
    exerciseText: '#7FD8CB',
    projBg: '#2B1F40',
    projText: '#C9AEF0',
    lekBg: '#3A1A2A',
    lekText: '#F2A2C6',
    noticeBg: '#3A2614',
    noticeText: '#F4A762',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Class types used in PK timetables (Elementy UI · "Typ zajęć"). */
export type ClassKindAll = 'WYK' | 'ĆW' | 'LAB' | 'PROJ' | 'LEK';

export const ClassKindColors: Record<ClassKindAll, { bg: ThemeColor; text: ThemeColor }> = {
  WYK: { bg: 'lectureBg', text: 'lectureText' },
  ĆW: { bg: 'exerciseBg', text: 'exerciseText' },
  LAB: { bg: 'labBg', text: 'labText' },
  PROJ: { bg: 'projBg', text: 'projText' },
  LEK: { bg: 'lekBg', text: 'lekText' },
};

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
