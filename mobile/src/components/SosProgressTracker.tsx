import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { alertProgress, SosProgressInput } from '../lib/alertProgress';
import { radii, spacing, type Theme } from '../theme';

/** Static three-step tracker: no animation, so it also respects Reduce motion. */
export function SosProgressTracker({ alert }: { alert: SosProgressInput }) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const progress = alertProgress(alert);

  if (progress.cancelled) {
    return (
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel="Cancelled by you"
        style={styles.cancelled}
      >
        <Ionicons name="close-circle" size={18} color={colors.inkSoft} />
        <Text style={styles.cancelledText}>Cancelled by you</Text>
      </View>
    );
  }

  const stepColors = [colors.redText, colors.amberText, colors.greenText];

  return (
    <View
      style={styles.tracker}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`SOS progress, step ${progress.currentIndex + 1} of 3`}
      accessibilityValue={{ min: 1, max: 3, now: progress.currentIndex + 1 }}
    >
      <View style={styles.stepsRow}>
        {progress.steps.map((step, index) => (
          <View
            key={step.label}
            accessible
            accessibilityRole="text"
            accessibilityState={{ selected: step.current }}
            accessibilityLabel={`${step.accessibilityLabel}${step.current ? ', current step' : ''}`}
            style={[styles.step, step.current && styles.stepCurrent]}
          >
            <View
              style={[
                styles.stepIcon,
                { borderColor: stepColors[index], backgroundColor: step.current ? colors.surface : colors.bg },
              ]}
            >
              <Ionicons name={step.icon} size={16} color={stepColors[index]} />
            </View>
            <Text style={[styles.stepText, step.current && styles.stepTextCurrent]} numberOfLines={3}>
              {step.label}
            </Text>
          </View>
        ))}
      </View>
      {progress.acknowledgedBy ? (
        <Text style={styles.acknowledgedBy}>Acknowledged by {progress.acknowledgedBy}</Text>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    tracker: {
      gap: spacing.sm,
    },
    stepsRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    step: {
      flex: 1,
      minHeight: 64,
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: spacing.xs,
      paddingHorizontal: 2,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    stepCurrent: {
      borderColor: colors.lineStrong,
      backgroundColor: colors.surfaceAlt,
    },
    stepIcon: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepText: {
      textAlign: 'center',
      fontSize: 12,
      lineHeight: 16,
      color: colors.inkSoft,
      fontWeight: '500',
    },
    stepTextCurrent: {
      color: colors.ink,
      fontWeight: '800',
    },
    acknowledgedBy: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.inkSoft,
      fontWeight: '600',
      paddingHorizontal: spacing.sm,
    },
    cancelled: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    cancelledText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.inkSoft,
    },
  });
