import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { font, Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const color = themeColor ? theme[themeColor] : type === 'linkPrimary' ? theme.primaryInk : theme.text;

  return <Text style={[{ color }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    ...font(500),
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    ...font(700),
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    ...font(500),
  },
  title: {
    fontSize: 48,
    ...font(600),
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    ...font(600),
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
    ...font(400),
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    ...font(400),
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
