import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { timeAgo } from '../lib/format';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { Broadcast } from '../types';

const createSeverityMeta = ({ colors }: Theme) =>
  ({
  info: {
    bg: colors.navySoft,
    fg: colors.brandText,
    icon: 'information-circle' as const,
    label: 'Announcement',
  },
  warning: {
    bg: colors.amberSoft,
    fg: colors.amberText,
    icon: 'alert-circle' as const,
    label: 'Advisory',
  },
  emergency: {
    bg: colors.redSoft,
    fg: colors.redDeep,
    icon: 'warning' as const,
    label: 'Emergency',
  },
});

export function BroadcastBanner({
  broadcast,
  onPress,
  showInactive = false,
}: {
  broadcast: Broadcast;
  onPress?: () => void;
  showInactive?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const severityMeta = useMemo(() => createSeverityMeta(theme), [theme]);
  const styles = useMemo(() => createStyles(theme), [theme]);
  const meta = severityMeta[broadcast.severity];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${meta.label}: ${broadcast.title}`}
      style={({ pressed }) => [
        styles.wrap,
        { backgroundColor: meta.bg },
        !broadcast.active && styles.inactive,
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.glass }]}>
        <Ionicons name={meta.icon} size={19} color={meta.fg} />
      </View>
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={[styles.label, { color: meta.fg }]}>
            {broadcast.scope === 'campus' ? 'CAMPUS' : broadcast.programCode ?? 'PROGRAM'} ·{' '}
            {meta.label.toUpperCase()}
          </Text>
          {!broadcast.active && showInactive ? (
            <Text style={styles.ended}>ENDED</Text>
          ) : null}
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {broadcast.title}
        </Text>
        <Text style={styles.message} numberOfLines={2}>
          {broadcast.message}
        </Text>
        <Text style={styles.meta}>
          {timeAgo(broadcast.createdAt)} · {broadcast.createdBy}
        </Text>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={meta.fg} /> : null}
    </Pressable>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  inactive: {
    opacity: 0.72,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    gap: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  ended: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.muted,
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.1,
  },
  message: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  meta: {
    fontSize: 10.5,
    color: colors.muted,
    marginTop: 2,
  },
});
