import { Ionicons } from '@expo/vector-icons';
import React, { useState, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Text } from './AppText';
import { useApp } from '../context/AppContext';
import { textScaleFactor } from '../lib/accessibility';
import { tapFeedback } from '../lib/haptics';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';

type IconName = keyof typeof Ionicons.glyphMap;

export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <View style={[styles.card, padded && styles.cardPadded, style]}>{children}</View>;
}

type ButtonVariant = 'primary' | 'danger' | 'secondary' | 'soft' | 'ghost' | 'success';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  fullWidth,
  style,
  compact,
  accessibilityLabel,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const buttonPalettes = useMemo(() => createButtonPalettes(theme), [theme]);
  const styles = useMemo(() => createStyles(theme), [theme]);
  const palette = buttonPalettes[variant];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled }}
      onPress={onPress}
      disabled={isDisabled}
      android_ripple={{ color: palette.ripple }}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Ionicons name={icon} size={compact ? 16 : 19} color={palette.text} /> : null}
          <Text
            style={[
              styles.buttonText,
              compact && styles.buttonTextCompact,
              { color: palette.text },
            ]}
            numberOfLines={2}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const createButtonPalettes = ({ colors }: Theme): Record<
  ButtonVariant,
  { background: string; border: string; text: string; ripple: string }
> =>
  ({
  primary: {
    background: colors.navy,
    border: colors.navy,
    text: colors.white,
    ripple: colors.fillGlassStrong,
  },
  danger: {
    background: colors.red,
    border: colors.red,
    text: colors.white,
    ripple: colors.fillGlassStrong,
  },
  success: {
    background: colors.green,
    border: colors.green,
    text: colors.white,
    ripple: colors.fillGlassStrong,
  },
  secondary: {
    background: colors.surface,
    border: colors.lineStrong,
    text: colors.ink,
    ripple: colors.ripple,
  },
  soft: {
    background: colors.navySoft,
    border: colors.navySoft,
    text: colors.brandText,
    ripple: colors.ripple,
  },
  ghost: {
    background: 'transparent',
    border: 'transparent',
    text: colors.brandText,
    ripple: colors.ripple,
  },
});

export function Badge({
  label,
  tone = 'neutral',
  icon,
  style,
  uppercase = true,
}: {
  label: string;
  tone?: 'red' | 'amber' | 'green' | 'blue' | 'navy' | 'neutral' | 'purple';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  uppercase?: boolean;
}) {
  const theme = useTheme();
  const badgePalettes = useMemo(() => createBadgePalettes(theme), [theme]);
  const styles = useMemo(() => createStyles(theme), [theme]);
  const palette = badgePalettes[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      {icon ? <Ionicons name={icon} size={12} color={palette.fg} /> : null}
      <Text style={[styles.badgeText, { color: palette.fg }, ...(uppercase === false ? [{ textTransform: 'none' as const }] : [])]}>{label}</Text>
    </View>
  );
}

const createBadgePalettes = ({ colors }: Theme) =>
  ({
  red: { bg: colors.redSoft, fg: colors.redDeep },
  amber: { bg: colors.amberSoft, fg: colors.amberText },
  green: { bg: colors.greenSoft, fg: colors.greenText },
  blue: { bg: colors.blueSoft, fg: colors.blueText },
  navy: { bg: colors.navySoft, fg: colors.brandText },
  purple: { bg: colors.purpleSoft, fg: colors.purpleText },
  neutral: { bg: colors.neutralSoft, fg: colors.inkSoft },
});

export function Avatar({
  initials,
  size = 44,
  background,
  color,
}: {
  initials: string;
  size?: number;
  background?: string;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: background ?? colors.navy,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{ color: color ?? colors.white, fontWeight: '800', fontSize: size * 0.36, letterSpacing: 0.3 }}
      >
        {initials}
      </Text>
    </View>
  );
}

export function Field({
  label,
  error,
  helper,
  style,
  onFocus,
  onBlur,
  accessibilityLabel,
  accessibilityHint,
  ...props
}: TextInputProps & {
  label?: string;
  error?: string | null;
  helper?: string;
  style?: StyleProp<TextStyle>;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { prefs } = useApp();
  const scale = textScaleFactor(prefs.textScale);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        selectionColor={colors.brandText}
        keyboardAppearance={theme.isDark ? 'dark' : 'light'}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint ?? (error ?? helper)}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          focused && styles.inputFocused,
          scale !== 1 && {
            fontSize: Math.round(16 * scale),
            minHeight: Math.round(52 * scale),
          },
          error ? styles.inputError : null,
          style,
        ]}
        {...props}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
      {!error && helper ? <Text style={styles.fieldHelper}>{helper}</Text> : null}
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
  style,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const { font } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={font.section}>{title}</Text>
      {action && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={action}
          style={({ pressed }) => [styles.sectionActionButton, pressed && styles.pressed]}
        >
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type SegmentOption<T extends string> = { value: T; label: string; icon?: IconName };

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const compact = width < 380;
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (selected) return;
              tapFeedback();
              onChange(option.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            android_ripple={{ color: colors.ripple }}
            style={({ pressed }) => [
              styles.segment,
              compact && styles.segmentCompact,
              selected && styles.segmentSelected,
              pressed && styles.pressed,
            ]}
          >
            {option.icon && !compact ? (
              <Ionicons
                name={option.icon}
                size={15}
                color={selected ? colors.brandText : colors.muted}
              />
            ) : null}
            <Text
              style={[
                styles.segmentText,
                compact && styles.segmentTextCompact,
                selected && styles.segmentTextSelected,
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function EmptyState({
  icon = 'shield-checkmark-outline',
  title,
  message,
  style,
}: {
  icon?: IconName;
  title: string;
  message: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={[styles.empty, style]}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.muted} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <View style={[styles.divider, style]} />;
}

export function InfoRow({
  icon,
  label,
  value,
  tone = 'default',
}: {
  icon: IconName;
  label: string;
  value: string;
  tone?: 'default' | 'danger' | 'success';
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const color = tone === 'danger' ? colors.redText : tone === 'success' ? colors.greenText : colors.muted;
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, { color: tone === 'default' ? colors.ink : color }]}>
        {value}
      </Text>
    </View>
  );
}

export const ui = StyleSheet.create({
  screenContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.huge,
    gap: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flexOne: { flex: 1 },
});

const createStyles = ({ colors, font, shadow }: Theme) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow.card,
  },
  cardPadded: {
    padding: spacing.lg,
  },
  button: {
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  buttonCompact: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  buttonTextCompact: {
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.45,
  },
  fullWidth: {
    width: '100%',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  fieldWrap: {
    gap: 7,
  },
  fieldLabel: {
    ...font.label,
  },
  input: {
    minHeight: 52,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: 12,
  },
  inputFocused: {
    borderColor: colors.brandText,
    backgroundColor: colors.surfaceAlt,
  },
  inputError: {
    borderColor: colors.red,
    backgroundColor: colors.redSoft,
  },
  fieldError: {
    color: colors.redText,
    fontSize: 13,
    lineHeight: 18,
  },
  fieldHelper: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sectionAction: {
    color: colors.brandText,
    fontWeight: '700',
    fontSize: 13,
  },
  sectionActionButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.bgDeep,
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  segmentCompact: {
    gap: 0,
    paddingHorizontal: 4,
  },
  segmentSelected: {
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  segmentTextCompact: {
    fontSize: 12,
  },
  segmentTextSelected: {
    color: colors.brandText,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.huge,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 320,
  },
  divider: {
    height: 1,
    backgroundColor: colors.line,
    width: '100%',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 7,
  },
  infoLabel: {
    fontSize: 13,
    color: colors.muted,
    flex: 1,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
    flexShrink: 1,
    textAlign: 'right',
  },
});
