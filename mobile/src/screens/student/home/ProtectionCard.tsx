import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { radii, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';

/** Navy status card: whether protection is on, live/demo state, silent SOS and location permission. */
export function ProtectionCard({
  hasActiveAlert,
  live,
  silentEnabled,
  permissionLabel,
}: {
  hasActiveAlert: boolean;
  live: boolean;
  silentEnabled: boolean;
  permissionLabel: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.protectionCard}>
      <View style={styles.protectionGlow} />
      <View style={styles.protectionTop}>
        <View style={styles.shieldCircle}>
          <Ionicons name="shield-checkmark" size={22} color={colors.white} />
        </View>
        <View style={styles.protectionText}>
          <Text style={styles.protectionTitle}>Protection is on</Text>
          <Text style={styles.protectionSub}>
            {hasActiveAlert
              ? 'Your SOS is active. Help has been notified.'
              : 'You can reach your program responders in one tap.'}
          </Text>
        </View>
        {live ? (
          <View style={styles.syncPill}>
            <View style={styles.syncDot} />
            <Text style={styles.syncText}>LIVE</Text>
          </View>
        ) : (
          <View style={styles.demoPill}>
            <Text style={styles.demoPillText}>DEMO</Text>
          </View>
        )}
      </View>

      <View style={styles.protectionStats}>
        <View style={styles.protectionStat}>
          <Ionicons
            name={silentEnabled ? 'volume-mute' : 'volume-high'}
            size={15}
            color={colors.onFillMuted}
          />
          <View>
            <Text style={styles.statLabel}>Silent SOS</Text>
            <Text style={styles.statValue}>
              {silentEnabled ? 'Shake enabled' : 'Off'}
            </Text>
          </View>
        </View>
        <View style={styles.protectionDivider} />
        <View style={styles.protectionStat}>
          <Ionicons name="location" size={15} color={colors.onFillMuted} />
          <View>
            <Text style={styles.statLabel}>Location</Text>
            <Text style={styles.statValue}>{permissionLabel}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  protectionCard: {
    backgroundColor: colors.hero,
    borderRadius: radii.lg,
    padding: spacing.lg,
    overflow: 'hidden',
    ...shadow.raised,
  },
  protectionGlow: {
    position: 'absolute',
    right: -50,
    top: -70,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: colors.fillGlass,
  },
  protectionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  shieldCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.fillGlass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  protectionText: {
    flex: 1,
    gap: 2,
  },
  protectionTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  protectionSub: {
    color: colors.onFillMuted,
    fontSize: 11.5,
    lineHeight: 16,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.green,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.white,
  },
  syncText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  demoPill: {
    backgroundColor: colors.fillGlass,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  demoPillText: {
    color: colors.onFillMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  protectionStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.fillGlassStrong,
  },
  protectionStat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  protectionDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.fillGlass,
    marginHorizontal: spacing.md,
  },
  statLabel: {
    color: colors.onFillMuted,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  statValue: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
});
