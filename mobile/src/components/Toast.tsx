import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState, useMemo } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
} from 'react-native';
import { Text } from './AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { ToastMessage } from '../types';

const createToneStyles = ({ colors }: Theme) =>
  ({
  info: { bg: colors.navy, icon: 'information-circle' as const },
  success: { bg: colors.green, icon: 'checkmark-circle' as const },
  warning: { bg: colors.amber, icon: 'alert-circle' as const },
  danger: { bg: colors.red, icon: 'warning' as const },
});

export function Toast({ toast }: { toast: ToastMessage }) {
  const theme = useTheme();
  const { colors } = theme;
  const toneStyles = useMemo(() => createToneStyles(theme), [theme]);
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const { prefs } = useApp();
  const opacity = useState(() => new Animated.Value(0))[0];
  const translateY = useState(() => new Animated.Value(-12))[0];
  const tone = toneStyles[toast.tone];

  useEffect(() => {
    if (prefs.reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [opacity, translateY, prefs.reduceMotion]);

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={toast.text}
      style={[
        styles.wrap,
        {
          top: insets.top + 8,
          backgroundColor: tone.bg,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <Ionicons name={tone.icon} size={20} color={colors.white} />
      <Text style={styles.text}>{toast.text}</Text>
    </Animated.View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    ...shadow.raised,
  },
  text: {
    flex: 1,
    color: colors.white,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
});
