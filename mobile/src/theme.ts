import { Platform, TextStyle, ViewStyle } from 'react-native';
import { darkPalette, lightPalette, type Palette } from './lib/themeTokens';

export { darkPalette, lightPalette } from './lib/themeTokens';
export type { Palette } from './lib/themeTokens';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  huge: 32,
};

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
};

export const motion = {
  fast: 140,
  base: 220,
  slow: 360,
  /** One full breath of the SOS attention ring. */
  sosPulse: 2_400,
};

export const layout = {
  maxWidth: 520,
  tabletMaxWidth: 840,
  desktopMaxWidth: 1160,
  gutter: 20,
  tabBarHeight: 68,
};

export type ThemeScheme = 'light' | 'dark';

export interface Shadows {
  card: ViewStyle;
  raised: ViewStyle;
}

export interface Fonts {
  display: TextStyle;
  title: TextStyle;
  section: TextStyle;
  body: TextStyle;
  small: TextStyle;
  label: TextStyle;
  mono: TextStyle;
}

export interface Theme {
  scheme: ThemeScheme;
  isDark: boolean;
  colors: Palette;
  font: Fonts;
  shadow: Shadows;
}

function makeShadows(scheme: ThemeScheme): Shadows {
  // In dark mode shadows barely read, so depth comes from lighter surfaces and hairlines;
  // we keep a soft, deeper shadow only for floating layers.
  const dark = scheme === 'dark';
  return {
    card: {
      shadowColor: dark ? '#000000' : '#0B2239',
      shadowOpacity: dark ? 0.35 : 0.07,
      shadowRadius: dark ? 10 : 14,
      shadowOffset: { width: 0, height: dark ? 3 : 5 },
      elevation: dark ? 1 : 2,
    },
    raised: {
      shadowColor: dark ? '#000000' : '#0B2239',
      shadowOpacity: dark ? 0.6 : 0.16,
      shadowRadius: 26,
      shadowOffset: { width: 0, height: 12 },
      elevation: 8,
    },
  };
}

function makeFonts(c: Palette): Fonts {
  return {
    display: Platform.select<TextStyle>({
      ios: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8, color: c.ink },
      android: { fontSize: 31, fontWeight: '800', letterSpacing: -0.4, color: c.ink },
      default: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8, color: c.ink },
    }) as TextStyle,
    title: {
      fontSize: 23,
      lineHeight: 28,
      fontWeight: '800',
      letterSpacing: -0.3,
      color: c.ink,
    },
    section: {
      fontSize: 16,
      lineHeight: 22,
      fontWeight: '700',
      color: c.ink,
      letterSpacing: -0.1,
    },
    body: {
      fontSize: 15,
      lineHeight: 22,
      color: c.inkSoft,
    },
    small: {
      fontSize: 13,
      lineHeight: 18,
      color: c.muted,
    },
    label: {
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: c.muted,
    },
    mono: {
      fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
      fontSize: 13,
      letterSpacing: 0.4,
      color: c.inkSoft,
    },
  };
}

function buildTheme(scheme: ThemeScheme): Theme {
  const colors = scheme === 'dark' ? darkPalette : lightPalette;
  return {
    scheme,
    isDark: scheme === 'dark',
    colors,
    font: makeFonts(colors),
    shadow: makeShadows(scheme),
  };
}

export const lightTheme: Theme = buildTheme('light');
export const darkTheme: Theme = buildTheme('dark');

export function themeFor(scheme: ThemeScheme): Theme {
  return scheme === 'dark' ? darkTheme : lightTheme;
}
