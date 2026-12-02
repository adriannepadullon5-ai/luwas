import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { EmergencyTypeBadge } from './EmergencyTypeBadge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { findPersonBySchoolId } from '../data/directory';
import { alertStatusMeta } from '../lib/alertStatus';
import { formatCoords, mapsUrl } from '../lib/geo';
import { formatDateTime, timeAgo } from '../lib/format';
import { alertProgress, isCancelledAlert } from '../lib/alertProgress';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { SosAlert } from '../types';
import { TileMap } from './TileMap';
import { Badge, Button, Divider } from './ui';

export function AlertDetailSheet({
  alert,
  perspective,
  onClose,
  onAcknowledge,
  onResolve,
  onCancel,
}: {
  alert: SosAlert | null;
  perspective: 'student' | 'admin';
  onClose: () => void;
  onAcknowledge?: () => void;
  onResolve?: () => void;
  onCancel?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  if (!alert) return null;

  const status = alertStatusMeta(alert.status);
  const progress = alertProgress(alert);
  const isSilent = alert.kind === 'silent';
  const hasLocation = alert.locationSource !== 'unavailable';
  const student = findPersonBySchoolId(alert.studentIdNumber);

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close details"
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.grabber} />
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.detailBadges}>
                <Badge label={status.label} tone={status.tone} icon={status.icon} />
                <EmergencyTypeBadge type={alert.emergencyType} />
              </View>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={colors.inkSoft} />
              </Pressable>
            </View>

            <View>
              <Text style={styles.title}>
                {perspective === 'admin'
                  ? alert.studentName
                  : isSilent
                    ? 'Silent SOS'
                    : 'SOS alert'}
              </Text>
              <Text style={styles.subtitle}>
                {alert.programName} · {alert.studentIdNumber} · {timeAgo(alert.createdAt)}
              </Text>
            </View>

            {hasLocation ? (
              <TileMap
                lat={alert.lat}
                lng={alert.lng}
                height={190}
                markers={[
                  {
                    id: alert.id,
                    lat: alert.lat,
                    lng: alert.lng,
                    tone: alert.status === 'resolved' ? 'green' : 'red',
                    selected: true,
                  },
                ]}
              />
            ) : (
              <View style={styles.noLocationBox}>
                <View style={styles.noLocationIcon}>
                  <Ionicons name="location-outline" size={22} color={colors.redText} />
                </View>
                <Text style={styles.noLocationTitle}>No location available</Text>
                <Text style={styles.noLocationText}>
                  The student did not share a location with this alert. Contact them directly.
                </Text>
              </View>
            )}

            <View style={styles.locationBox}>
              <View style={styles.locationIcon}>
                <Ionicons
                  name={hasLocation ? 'location' : 'location-outline'}
                  size={20}
                  color={colors.redText}
                />
              </View>
              <View style={styles.locationTextWrap}>
                <Text style={styles.locationLabel}>{alert.locationLabel}</Text>
                <Text style={styles.coords}>
                  {hasLocation
                    ? formatCoords(alert.lat, alert.lng)
                    : 'No coordinates were shared'}
                </Text>
              </View>
              {hasLocation ? (
                <Pressable
                  onPress={() => Linking.openURL(mapsUrl(alert.lat, alert.lng, alert.locationLabel)).catch(() => undefined)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Open location in maps"
                  style={styles.iconButton}
                >
                  <Ionicons name="open-outline" size={20} color={colors.brandText} />
                </Pressable>
              ) : null}
            </View>

            {alert.locationSource === 'unavailable' ? (
              <View style={styles.note}>
                <Ionicons name="warning-outline" size={18} color={colors.redText} />
                <Text style={styles.noteText}>
                  No location was available. Contact the student directly before sending anyone.
                </Text>
              </View>
            ) : alert.locationSource === 'last-known' ? (
              <View style={styles.note}>
                <Ionicons name="warning-outline" size={18} color={colors.amberText} />
                <Text style={styles.noteText}>
                  This is the last known position of the student, not a fresh fix. They may have moved.
                </Text>
              </View>
            ) : alert.locationSource === 'manual' ? (
              <View style={styles.note}>
                <Ionicons name="information-circle-outline" size={18} color={colors.amberText} />
                <Text style={styles.noteText}>
                  The student chose this campus landmark because GPS was unavailable. Confirm the
                  exact spot when you reach the building.
                </Text>
              </View>
            ) : null}

            {isSilent ? (
              <View style={styles.note}>
                <Ionicons name="volume-mute" size={16} color={colors.purpleText} />
                <Text style={styles.noteText}>
                  This was a silent SOS triggered by shaking the phone. No alarm sound was
                  played, and the student may not be able to speak.
                </Text>
              </View>
            ) : null}

            {perspective === 'admin' &&
            (alert.studentDisability || alert.caregiverName || alert.caregiverPhone) ? (
              <View style={styles.supportBox}>
                <View style={styles.supportHeader}>
                  <Ionicons name="accessibility-outline" size={17} color={colors.brandText} />
                  <Text style={styles.supportTitle}>How to support this student</Text>
                </View>

                {alert.studentDisability ? (
                  <View style={styles.supportRow}>
                    <Text style={styles.supportLabel}>Accessibility need</Text>
                    <Text style={styles.supportValue}>{alert.studentDisability}</Text>
                  </View>
                ) : null}

                {alert.caregiverName || alert.caregiverPhone ? (
                  <View style={styles.supportRow}>
                    <View style={styles.supportContact}>
                      <Text style={styles.supportLabel}>Trusted emergency contact</Text>
                      <Text style={styles.supportValue}>
                        {alert.caregiverName || 'Emergency contact'}
                        {alert.caregiverPhone ? ` · ${alert.caregiverPhone}` : ''}
                      </Text>
                    </View>
                    {alert.caregiverPhone ? (
                      <Button
                        label="Call"
                        icon="call-outline"
                        variant="soft"
                        compact
                        onPress={() =>
                          Linking.openURL(
                            `tel:${alert.caregiverPhone?.replace(/[^\d+]/g, '')}`,
                          ).catch(() => undefined)
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {isCancelledAlert(alert) ? (
              <View
                accessible
                accessibilityRole="text"
                accessibilityLabel="Cancelled by you"
                style={styles.cancelledBox}
              >
                <Ionicons name="close-circle" size={18} color={colors.inkSoft} />
                <Text style={styles.cancelledText}>Cancelled by you</Text>
              </View>
            ) : (
              <View
                style={styles.timeline}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={`SOS progress, step ${progress.currentIndex + 1} of 3`}
                accessibilityValue={{ min: 1, max: 3, now: progress.currentIndex + 1 }}
              >
                <TimelineRow
                  icon="paper-plane"
                  title="Sent"
                  detail={formatDateTime(alert.createdAt)}
                  active
                  stepNumber={1}
                  current={progress.currentIndex === 0}
                />
                <TimelineRow
                  icon="shield-checkmark"
                  title="Responder acknowledged"
                  detail={
                    alert.acknowledgedAt
                      ? `${alert.acknowledgedBy ?? 'Responder'} · ${formatDateTime(alert.acknowledgedAt)}`
                      : 'Waiting for a responder'
                  }
                  active={Boolean(alert.acknowledgedAt)}
                  stepNumber={2}
                  current={progress.currentIndex === 1}
                />
                <TimelineRow
                  icon="checkmark-done"
                  title="Resolved"
                  detail={alert.resolvedAt ? formatDateTime(alert.resolvedAt) : 'Not yet resolved'}
                  active={Boolean(alert.resolvedAt)}
                  stepNumber={3}
                  current={progress.currentIndex === 2}
                  last
                />
              </View>
            )}

            <Text style={styles.meta}>
              Location was captured when the alert was sent. Signal source:{' '}
              {alert.device ?? 'Luwas app'}.
            </Text>

            <Divider />

            {perspective === 'admin' ? (
              <View style={styles.actions}>
                {alert.status === 'active' && onAcknowledge ? (
                  <Button
                    label="Acknowledge alert"
                    icon="shield-checkmark-outline"
                    variant="primary"
                    onPress={onAcknowledge}
                    style={styles.action}
                  />
                ) : null}
                {alert.status !== 'resolved' && onResolve ? (
                  <Button
                    label="Mark resolved"
                    icon="checkmark-done"
                    variant="success"
                    onPress={onResolve}
                    style={styles.action}
                  />
                ) : null}
              </View>
            ) : alert.status !== 'resolved' && onCancel ? (
              <Button
                label="I'm safe — cancel this alert"
                icon="close-circle-outline"
                variant="secondary"
                onPress={onCancel}
                fullWidth
              />
            ) : null}

            {perspective === 'admin' && student?.contact ? (
              <Button
                label="Call student"
                icon="call-outline"
                variant="soft"
                onPress={() => Linking.openURL(`tel:${student.contact?.replace(/\s/g, '')}`).catch(() => undefined)}
                fullWidth
              />
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function TimelineRow({
  icon,
  title,
  detail,
  active,
  stepNumber,
  current,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  active: boolean;
  stepNumber: number;
  current: boolean;
  last?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      style={styles.timelineRow}
      accessible
      accessibilityRole="text"
      accessibilityState={{ selected: current }}
      accessibilityLabel={`Step ${stepNumber} of 3: ${title}${current ? ', current step' : ''}`}
    >
      <View style={styles.timelineMarker}>
        <View style={[styles.timelineDot, active && styles.timelineDotActive]}>
          <Ionicons name={icon} size={13} color={active ? colors.white : colors.muted} />
        </View>
        {!last ? <View style={styles.timelineLine} /> : null}
      </View>
      <View style={styles.timelineText}>
        <Text style={styles.timelineTitle}>{title}</Text>
        <Text style={styles.timelineDetail}>{detail}</Text>
      </View>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: spacing.sm,
  },
  grabber: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    flexShrink: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 3,
    lineHeight: 18,
  },
  locationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noLocationBox: {
    minHeight: 190,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: 5,
  },
  noLocationIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noLocationTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.ink,
  },
  noLocationText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    textAlign: 'center',
  },
  locationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTextWrap: {
    flex: 1,
    gap: 2,
  },
  locationLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  coords: {
    fontSize: 11.5,
    color: colors.muted,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.purpleSoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noteText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.inkSoft,
  },
  supportBox: {
    gap: spacing.sm,
    backgroundColor: colors.navySoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  supportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  supportTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.brandText,
    letterSpacing: 0.2,
  },
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  supportContact: {
    flex: 1,
    gap: 1,
  },
  supportLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  supportValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
    lineHeight: 18,
  },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  cancelledText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.inkSoft,
  },
  timeline: {
    gap: 0,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timelineMarker: {
    alignItems: 'center',
    width: 24,
  },
  timelineDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotActive: {
    backgroundColor: colors.navy,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.line,
    minHeight: 22,
  },
  timelineText: {
    flex: 1,
    paddingBottom: spacing.md,
  },
  timelineTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  timelineDetail: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
    lineHeight: 17,
  },
  meta: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
