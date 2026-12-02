import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { EmergencyTypeBadge } from './EmergencyTypeBadge';
import { alertStatusMeta } from '../lib/alertStatus';
import { emergencyTypeMeta } from '../lib/emergencyType';
import { initialsFrom, timeAgo } from '../lib/format';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { SosAlert } from '../types';
import { Badge, Button } from './ui';

export function AlertCard({
  alert,
  perspective,
  onPress,
  onAcknowledge,
  onResolve,
  onCancel,
}: {
  alert: SosAlert;
  perspective: 'student' | 'admin';
  onPress?: () => void;
  onAcknowledge?: () => void;
  onResolve?: () => void;
  onCancel?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const status = alertStatusMeta(alert.status);
  const isActive = alert.status === 'active';
  const isSilent = alert.kind === 'silent';
  const title = perspective === 'admin' ? alert.studentName : isSilent ? 'Silent SOS' : 'SOS alert';
  const subtitle =
    perspective === 'admin'
      ? `${alert.programCode} · ${alert.studentIdNumber}`
      : alert.programName;

  return (
    <View style={[styles.card, isActive && styles.cardActive]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title} alert, ${status.label}, ${alert.locationLabel}`}
        style={({ pressed }) => pressed && { opacity: 0.75 }}
      >
        <View style={styles.header}>
          <View
            style={[
              styles.icon,
              {
                backgroundColor: isSilent ? colors.purpleSoft : colors.redSoft,
              },
            ]}
          >
            {perspective === 'admin' ? (
              <Text style={styles.avatarText}>{initialsFrom(alert.studentName)}</Text>
            ) : (
              <Ionicons
                name={isSilent ? 'volume-mute' : 'warning'}
                size={22}
                color={isSilent ? colors.purpleText : colors.redText}
              />
            )}
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.time}>{timeAgo(alert.createdAt)}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.muted} />
          </View>
        </View>

        <View style={styles.badges}>
          <Badge label={status.label} tone={status.tone} icon={status.icon} />
          {emergencyTypeMeta(alert.emergencyType) ? (
            <EmergencyTypeBadge type={alert.emergencyType} />
          ) : (
            <Badge
              label={isSilent ? 'Silent' : 'SOS'}
              tone={isSilent ? 'purple' : 'red'}
              icon={isSilent ? 'volume-mute' : 'alert-circle'}
            />
          )}
        </View>

        {alert.status !== 'resolved' ? (
          <View style={styles.locationRow}>
            <Ionicons name="location" size={15} color={colors.redText} />
            <Text style={styles.location} numberOfLines={2}>
              {alert.locationLabel}
            </Text>
          </View>
        ) : null}
      </Pressable>

      {onAcknowledge || onResolve || onCancel ? (
        <View style={styles.actions}>
          {onCancel ? (
            <Button
              label="Cancel alert"
              variant="secondary"
              compact
              icon="close-circle-outline"
              onPress={onCancel}
              style={styles.action}
            />
          ) : null}
          {onAcknowledge ? (
            <Button
              label="Acknowledge"
              variant="primary"
              compact
              icon="checkmark"
              onPress={onAcknowledge}
              style={styles.action}
            />
          ) : null}
          {onResolve ? (
            <Button
              label="Mark resolved"
              variant="success"
              compact
              icon="checkmark-done"
              onPress={onResolve}
              style={styles.action}
            />
          ) : null}
          {onPress ? (
            <Button
              label="Location"
              variant="soft"
              compact
              icon="map-outline"
              onPress={onPress}
              style={styles.action}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function AlertTypeIcon({
  kind,
  size = 20,
}: {
  kind: SosAlert['kind'];
  size?: number;
}) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <Ionicons
      name={kind === 'silent' ? 'volume-mute' : 'warning'}
      size={size}
      color={kind === 'silent' ? colors.purpleText : colors.redText}
    />
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadow.card,
  },
  cardActive: {
    borderColor: colors.redLine,
    borderLeftWidth: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.1,
  },
  subtitle: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: '500',
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  time: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    padding: 10,
  },
  location: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.inkSoft,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
