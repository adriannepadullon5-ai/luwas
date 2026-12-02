import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { EmergencyTypeChips } from '../../../components/EmergencyTypeChips';
import { SosProgressTracker } from '../../../components/SosProgressTracker';
import { Button, ui } from '../../../components/ui';
import { timeAgo } from '../../../lib/format';
import { isStaleSos } from '../../../lib/sosPresentation';
import { radii, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';
import { EmergencyType, SosAlert } from '../../../types';

/** Shown while the student has an alert that is not resolved yet. */
export function ActiveSosCard({
  alert: activeAlert,
  onCancel,
  onDetails,
  onSetType,
}: {
  alert: SosAlert;
  onCancel: () => void;
  onDetails: () => void;
  onSetType: (type: EmergencyType) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
      <View style={styles.activeSosCard}>
        <View style={styles.activeTop}>
          <View style={styles.activeIcon}>
            <Ionicons
              name={activeAlert.kind === 'silent' ? 'volume-mute' : 'warning'}
              size={20}
              color={colors.redText}
            />
          </View>
          <View style={styles.activeText}>
            <Text style={styles.activeTitle}>
              {activeAlert.kind === 'silent' ? 'Silent SOS is active' : 'SOS is active'}
            </Text>
            <Text style={styles.activeSub}>
              {isStaleSos(activeAlert)
                ? 'Still need help? Send a new SOS.'
                : `Sent ${timeAgo(activeAlert.createdAt)} · ${
                    activeAlert.status === 'acknowledged'
                      ? 'Help is on the way'
                      : 'Waiting for a responder'
                  }`}
            </Text>
          </View>
        </View>
        <SosProgressTracker alert={activeAlert} />
        <View style={styles.typeSection}>
          <Text style={styles.typeTitle}>What kind of emergency? (optional)</Text>
          <EmergencyTypeChips
            selected={activeAlert.emergencyType}
            pending={activeAlert.emergencyTypePending}
            onSelect={onSetType}
          />
        </View>
        <View style={styles.activeLocation}>
          <Ionicons name="location" size={14} color={colors.redText} />
          <Text style={styles.activeLocationText} numberOfLines={2}>
            {activeAlert.locationLabel}
          </Text>
        </View>
        <View style={styles.activeActions}>
          <Button
            label="I'm safe — cancel"
            variant="secondary"
            compact
            icon="close-circle-outline"
            onPress={onCancel}
            style={ui.flexOne}
          />
          <Button
            label="Details"
            variant="soft"
            compact
            icon="map-outline"
            onPress={onDetails}
            style={ui.flexOne}
          />
        </View>
      </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  activeSosCard: {
    backgroundColor: colors.redSoft,
    borderWidth: 1.5,
    borderColor: colors.redLine,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  activeTop: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  activeIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeText: {
    flex: 1,
    gap: 2,
  },
  activeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.ink,
  },
  activeSub: {
    fontSize: 11.5,
    color: colors.inkSoft,
    lineHeight: 16,
  },
  typeSection: {
    gap: spacing.sm,
  },
  typeTitle: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.inkSoft,
  },
  activeLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activeLocationText: {
    flex: 1,
    fontSize: 12,
    color: colors.inkSoft,
    fontWeight: '500',
  },
  activeActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
