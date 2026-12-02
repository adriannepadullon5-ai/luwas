/**
 * Pure colour tokens. Kept free of React Native imports so contrast checks can run in Node.
 * Components should still read them through `useTheme()`, never import a palette directly.
 */
export interface Palette {
  bg: string;
  bgDeep: string;
  surface: string;
  surfaceAlt: string;
  neutralSoft: string;
  ink: string;
  inkSoft: string;
  muted: string;
  /** Strongest text colour, used by the high-contrast accessibility option. */
  inkMax: string;
  line: string;
  lineStrong: string;

  navy: string;
  navyDeep: string;
  navySoft: string;
  /** Large hero cards: calmer than `navy` in dark mode. White text sits on it. */
  hero: string;
  brandText: string;

  red: string;
  /** Deep red FILL (emergency surfaces); white text sits on it in both modes. */
  redDark: string;
  redDeep: string;
  redSoft: string;
  redLine: string;
  redText: string;

  green: string;
  greenSoft: string;
  greenText: string;
  amber: string;
  amberSoft: string;
  amberLine: string;
  amberWash: string;
  amberText: string;
  blue: string;
  blueSoft: string;
  blueText: string;
  purple: string;
  purpleSoft: string;
  purpleText: string;

  white: string;
  black: string;
  /** Text and panels that sit on a coloured emergency fill. */
  onFillSoft: string;
  onFillMuted: string;
  onFillFaint: string;
  onFillWarning: string;
  onFillDanger: string;
  fillGlass: string;
  fillGlassStrong: string;
  overlay: string;
  /** Translucent panel that floats above the map. */
  glass: string;
  /** Ripple / pressed tint for light surfaces. */
  ripple: string;
  /** Backdrop behind the phone frame on wide screens. */
  shell: string;
  mapBg: string;
  /** Dark tint laid over bright street tiles at night. */
  mapNightTint: string;
  /** Small centre crosshair on the map. */
  mapCrosshair: string;
}

export const lightPalette: Palette = {
  bg: '#F4F7FA',
  bgDeep: '#E9EFF5',
  surface: '#FFFFFF',
  surfaceAlt: '#FBFCFE',
  neutralSoft: '#EEF2F6',
  ink: '#0B2239',
  inkSoft: '#3E5468',
  muted: '#596A7B',
  inkMax: '#000000',
  line: '#DDE5ED',
  lineStrong: '#C6D2DE',

  navy: '#0F3556',
  navyDeep: '#08243D',
  navySoft: '#E7EFF6',
  hero: '#0F3556',
  brandText: '#0F3556',

  red: '#C62828',
  redDark: '#991B1B',
  redDeep: '#991B1B',
  redSoft: '#FDECEC',
  redLine: '#F3C4C4',
  redText: '#B42323',

  green: '#0E7C5A',
  greenSoft: '#E7F6F0',
  greenText: '#0B6B4E',
  amber: '#B45309',
  amberSoft: '#FDF3E3',
  amberLine: '#EFD3A6',
  amberWash: '#FFFCF6',
  amberText: '#9A4507',
  blue: '#1D4ED8',
  blueSoft: '#E8EEFD',
  blueText: '#1D4ED8',
  purple: '#6D28D9',
  purpleSoft: '#F0EAFD',
  purpleText: '#6D28D9',

  white: '#FFFFFF',
  black: '#000000',
  onFillSoft: '#FFE9E9',
  onFillMuted: '#FFD9D9',
  onFillFaint: '#FFC9C9',
  onFillWarning: '#FFF6C7',
  onFillDanger: '#FFD1D1',
  fillGlass: 'rgba(255, 255, 255, 0.14)',
  fillGlassStrong: 'rgba(255, 255, 255, 0.22)',
  overlay: 'rgba(8, 20, 32, 0.55)',
  glass: 'rgba(255, 255, 255, 0.94)',
  ripple: 'rgba(11, 34, 57, 0.08)',
  shell: '#DCE5EC',
  mapBg: '#DCE5EC',
  mapNightTint: 'rgba(6, 12, 24, 0.5)',
  mapCrosshair: 'rgba(15, 53, 86, 0.25)',
};

export const darkPalette: Palette = {
  bg: '#0A101C',
  bgDeep: '#060B14',
  surface: '#121A2B',
  surfaceAlt: '#172238',
  neutralSoft: '#1B263B',
  ink: '#EDF3FA',
  inkSoft: '#BAC8D6',
  muted: '#8FA2B6',
  inkMax: '#FFFFFF',
  line: '#222F46',
  lineStrong: '#344560',

  navy: '#2F6FB5',
  navyDeep: '#102A4A',
  navySoft: '#152842',
  hero: '#15395F',
  brandText: '#8FC1F2',

  red: '#D33333',
  redDark: '#A31F1F',
  redDeep: '#FCA5A5',
  redSoft: '#3A1618',
  redLine: '#5C2326',
  redText: '#FF8F8F',

  green: '#0E7C5A',
  greenSoft: '#0F2E26',
  greenText: '#5EDDB0',
  amber: '#B45309',
  amberSoft: '#33240F',
  amberLine: '#5A4119',
  amberWash: '#1E1810',
  amberText: '#F6B05A',
  blue: '#2F62E0',
  blueSoft: '#16213F',
  blueText: '#9DB8FF',
  purple: '#7C3AED',
  purpleSoft: '#241B3F',
  purpleText: '#C9B0FF',

  white: '#FFFFFF',
  black: '#000000',
  onFillSoft: '#FFE9E9',
  onFillMuted: '#FFD9D9',
  onFillFaint: '#FFC9C9',
  onFillWarning: '#FFF6C7',
  onFillDanger: '#FFD1D1',
  fillGlass: 'rgba(255, 255, 255, 0.14)',
  fillGlassStrong: 'rgba(255, 255, 255, 0.22)',
  overlay: 'rgba(0, 0, 0, 0.66)',
  glass: 'rgba(18, 26, 43, 0.92)',
  ripple: 'rgba(255, 255, 255, 0.10)',
  shell: '#05080F',
  mapBg: '#1B2638',
  mapNightTint: 'rgba(6, 12, 24, 0.5)',
  mapCrosshair: 'rgba(255, 255, 255, 0.35)',
};
