import React from 'react';
import { StyleSheet, Text as NativeText, TextProps, TextStyle } from 'react-native';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { textScaleFactor } from '../lib/accessibility';
import { darkPalette, lightPalette, Palette } from '../theme';

const softInk = (palette: Palette) =>
  [palette.ink, palette.inkSoft, palette.muted].map((color) => color.toLowerCase());

/** Text colours that high-contrast mode should push to the strongest ink (in either palette). */
const HIGH_CONTRAST_TARGETS = new Set([...softInk(lightPalette), ...softInk(darkPalette)]);

const LIGHT_WEIGHTS = new Set(['normal', '400', '500', '600']);

/**
 * Drop-in replacement for React Native's Text.
 *
 * It applies the in-app text size and high-contrast preferences without forcing
 * every screen to know about accessibility settings. System font scaling still
 * applies on top of this, so both controls work together.
 */
export function Text({ style, ...props }: TextProps) {
  const { prefs } = useApp();
  const { colors } = useTheme();
  const factor = textScaleFactor(prefs.textScale);
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;

  if (factor === 1 && !prefs.highContrastText) {
    return <NativeText style={style} {...props} />;
  }

  const adjusted: Record<string, unknown> = { ...(flat ?? {}) };

  if (typeof adjusted.fontSize === 'number' && factor !== 1) {
    adjusted.fontSize = Math.round(adjusted.fontSize * factor * 10) / 10;
  }
  if (typeof adjusted.lineHeight === 'number' && factor !== 1) {
    adjusted.lineHeight = Math.round(adjusted.lineHeight * factor * 10) / 10;
  }
  if (typeof adjusted.letterSpacing === 'number' && factor !== 1) {
    adjusted.letterSpacing = Math.round(adjusted.letterSpacing * factor * 100) / 100;
  }

  if (prefs.highContrastText) {
    if (
      typeof adjusted.color === 'string' &&
      HIGH_CONTRAST_TARGETS.has(adjusted.color.toLowerCase())
    ) {
      // Black on light, white on dark.
      adjusted.color = colors.inkMax;
    }
    const weight = String(adjusted.fontWeight ?? '');
    if (!weight || LIGHT_WEIGHTS.has(weight)) {
      adjusted.fontWeight = '700';
    }
  }

  return <NativeText style={[style, adjusted as TextStyle]} {...props} />;
}
