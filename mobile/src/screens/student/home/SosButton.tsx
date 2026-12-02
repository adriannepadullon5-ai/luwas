import React, { useEffect, useState, useMemo } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { useApp } from '../../../context/AppContext';
import { motion, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';

/** The single large SOS target. Starts the 5-second countdown. */
export function SosButton({ active, onPress }: { active: boolean; onPress: () => void }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { prefs } = useApp();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (active || prefs.reduceMotion) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: motion.sosPulse,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, prefs.reduceMotion, pulse]);

  return (
    <View style={styles.sosSection}>
      <View style={styles.sosHaloOuter}>
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.pulseRing,
            {
              opacity: pulse.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0, 0.32, 0],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1.34],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={styles.sosHaloInner}>
          <Pressable
            onPress={onPress}
            disabled={Boolean(active)}
            accessibilityRole="button"
            accessibilityLabel={
              active
                ? 'SOS already active'
                : 'Send SOS. A five second countdown will start.'
            }
            accessibilityHint={
              active
                ? 'Open your active alert from the home screen to cancel it.'
                : 'You can cancel during the five second countdown.'
            }
            accessibilityState={{ disabled: Boolean(active) }}
            style={({ pressed }) => [
              styles.sosButton,
              pressed && styles.sosPressed,
              active && styles.sosDisabled,
            ]}
          >
            <Text style={styles.sosText}>{active ? 'SENT' : 'SOS'}</Text>
            <Text style={styles.sosSub}>
              {active ? 'RESPONDERS ALERTED' : 'TAP TO SEND'}
            </Text>
          </Pressable>
        </View>
      </View>
      <Text style={styles.sosHint}>
        {active
          ? 'Your alert is with your program responders. Stay where you are if it is safe.'
          : 'A 5-second countdown lets you cancel if you tapped by mistake.'}
      </Text>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  sosSection: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  sosHaloOuter: {
    width: 246,
    height: 246,
    borderRadius: 123,
    borderWidth: 1,
    borderColor: colors.redLine,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 2,
    borderColor: colors.red,
  },
  sosHaloInner: {
    width: 218,
    height: 218,
    borderRadius: 109,
    borderWidth: 1,
    borderColor: colors.redLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosButton: {
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.red,
    shadowOpacity: 0.45,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
    borderWidth: 6,
    borderColor: colors.fillGlassStrong,
  },
  sosPressed: {
    transform: [{ scale: 0.97 }],
    backgroundColor: colors.redDark,
  },
  sosDisabled: {
    backgroundColor: colors.redDark,
    shadowOpacity: 0.2,
    opacity: 0.9,
  },
  sosText: {
    color: colors.white,
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: 2,
    lineHeight: 60,
  },
  sosSub: {
    color: colors.onFillMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.8,
    marginTop: 2,
  },
  sosHint: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.md,
    maxWidth: 300,
  },
});
