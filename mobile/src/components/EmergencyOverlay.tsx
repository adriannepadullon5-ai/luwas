import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState, useMemo } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { startEmergencyVibration, stopVibration } from '../lib/haptics';
import { sirenShouldPlay } from '../lib/emergencyAlerts';
import { useEmergencySiren } from '../hooks/useEmergencySiren';
import { formatDateTime } from '../lib/format';
import {
  CAMPUS_HOTLINE_DISPLAY,
  CAMPUS_HOTLINE_TEL,
  hotlineAccessibilityLabel,
} from '../lib/emergencyHotline';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { Broadcast } from '../types';

export function EmergencyOverlay({
  broadcast,
  onAcknowledge,
}: {
  broadcast: Broadcast | null;
  onAcknowledge: (id: string) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { prefs } = useApp();
  const visible = Boolean(broadcast);
  const [pulse] = useState(() => new Animated.Value(0));
  const [flash] = useState(() => new Animated.Value(0));
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);

  const reduceMotion = prefs.reduceMotion || systemReduceMotion;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setSystemReduceMotion(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setSystemReduceMotion,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      stopVibration();
      return;
    }
    startEmergencyVibration();
    return () => stopVibration();
  }, [visible, broadcast?.id]);

  useEmergencySiren(
    sirenShouldPlay({
      broadcastId: broadcast?.id ?? null,
      enabled: prefs.sirenEnabled,
      acknowledged: Boolean(broadcast && prefs.acknowledgedBroadcastIds.includes(broadcast.id)),
      backgrounded: false,
    }),
    prefs.raiseAlarmVolume,
  );

  useEffect(() => {
    if (!visible) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1_000,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1_000,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulse]);

  useEffect(() => {
    if (!visible || !prefs.visualAlerts || reduceMotion) {
      flash.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flash, {
          toValue: 1,
          duration: 380,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(flash, {
          toValue: 0,
          duration: 380,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, prefs.visualAlerts, reduceMotion, flash]);

  if (!broadcast) return null;

  const scopeLabel =
    broadcast.scope === 'campus'
      ? 'CAMPUS-WIDE EMERGENCY'
      : `${(broadcast.programName ?? 'PROGRAM').toUpperCase()} EMERGENCY`;

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent>
      <View style={styles.root}>
        {prefs.visualAlerts && !reduceMotion ? (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              StyleSheet.absoluteFill,
              styles.flashLayer,
              {
                opacity: flash.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 0.4],
                }),
              },
            ]}
          />
        ) : null}
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.topRow}>
              <View style={styles.brandRow}>
                <View style={styles.brandDot} />
                <Text style={styles.brand}>LUWAS</Text>
              </View>
              <View style={styles.livePill}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>ALERT ACTIVE</Text>
              </View>
            </View>

            <View style={styles.pulseWrap}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                    transform: [
                      {
                        scale: pulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 1.45],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <View style={styles.iconCircle}>
                <Ionicons name="warning" size={52} color={colors.redDark} />
              </View>
            </View>

            <Text style={styles.scope}>{scopeLabel}</Text>
            <Text style={styles.title}>{broadcast.title}</Text>
            <Text style={styles.message}>{broadcast.message}</Text>

            <View style={styles.instructions}>
              <Text style={styles.instructionsTitle}>What to do now</Text>
              <Instruction icon="walk-outline" text="Stay calm and stop what you are doing." />
              <Instruction
                icon="people-outline"
                text="Follow the instructions of campus officials and marshals."
              />
              <Instruction
                icon="location-outline"
                text="Move to the nearest safe assembly area if evacuation is advised."
              />
              <Instruction
                icon="call-outline"
                text="Call 911 only if someone is in immediate danger."
              />
            </View>

            <Text style={styles.meta}>
              Issued {formatDateTime(broadcast.createdAt)} by {broadcast.createdBy}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Acknowledge emergency"
              onPress={() => onAcknowledge(broadcast.id)}
              style={({ pressed }) => [styles.actionButton, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="checkmark-circle" size={22} color={colors.redDark} />
              <Text style={styles.actionText}>I understand — acknowledge</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hotlineAccessibilityLabel()}
              onPress={() => Linking.openURL(CAMPUS_HOTLINE_TEL).catch(() => undefined)}
              style={({ pressed }) => [
                styles.actionButton,
                styles.callButton,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons name="call" size={22} color={colors.redDark} />
              <Text style={styles.actionText}>Call campus hotline · {CAMPUS_HOTLINE_DISPLAY}</Text>
            </Pressable>

            <Text style={styles.vibrationNote}>
              {prefs.visualAlerts && !reduceMotion
                ? 'This device vibrates and the screen flashes until the alert is acknowledged.'
                : 'This device vibrates until the alert is acknowledged.'}
            </Text>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function Instruction({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.instructionRow}>
      <Ionicons name={icon} size={18} color={colors.white} style={styles.instructionIcon} />
      <Text style={styles.instructionText}>{text}</Text>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.redDark,
  },
  safe: {
    flex: 1,
  },
  flashLayer: {
    backgroundColor: colors.onFillWarning,
    zIndex: 1,
  },
  scroll: {
    zIndex: 2,
    flexGrow: 1,
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  topRow: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.white,
  },
  brand: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 15,
    letterSpacing: 2.4,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.fillGlassStrong,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.onFillDanger,
  },
  liveText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  pulseWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  pulseRing: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 3,
    borderColor: colors.white,
  },
  iconCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scope: {
    color: colors.onFillMuted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
    marginTop: spacing.lg,
  },
  title: {
    color: colors.white,
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.6,
    marginTop: spacing.sm,
    maxWidth: 480,
  },
  message: {
    color: colors.onFillSoft,
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: spacing.md,
    maxWidth: 460,
  },
  instructions: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.fillGlass,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.fillGlassStrong,
    padding: spacing.lg,
    marginTop: spacing.xl,
    gap: 10,
  },
  instructionsTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  instructionIcon: {
    marginTop: 1,
  },
  instructionText: {
    flex: 1,
    color: colors.onFillSoft,
    fontSize: 13.5,
    lineHeight: 19,
  },
  meta: {
    color: colors.onFillFaint,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  actionButton: {
    width: '100%',
    maxWidth: 460,
    minHeight: 56,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
  },
  actionText: {
    flexShrink: 1,
    color: colors.redDark,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  callButton: {
    marginTop: spacing.sm,
  },
  vibrationNote: {
    color: colors.onFillFaint,
    fontSize: 11,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});
