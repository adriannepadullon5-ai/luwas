import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, timeAgo } from '../lib/format';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { Broadcast } from '../types';
import { Badge, Button } from './ui';

const severityMeta = {
  info: { label: 'Announcement', tone: 'navy' as const, icon: 'information-circle' as const },
  warning: { label: 'Advisory', tone: 'amber' as const, icon: 'alert-circle' as const },
  emergency: { label: 'Emergency', tone: 'red' as const, icon: 'warning' as const },
};

export function BroadcastDetailSheet({
  broadcast,
  onClose,
  onEnd,
}: {
  broadcast: Broadcast | null;
  onClose: () => void;
  onEnd?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  if (!broadcast) return null;
  const meta = severityMeta[broadcast.severity];

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close announcement"
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.grabber} />
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.badges}>
                <Badge label={meta.label} tone={meta.tone} icon={meta.icon} />
                <Badge
                  label={broadcast.scope === 'campus' ? 'Campus-wide' : broadcast.programCode ?? 'Program'}
                  tone="neutral"
                />
                {broadcast.active ? (
                  <Badge label="Active" tone="green" />
                ) : (
                  <Badge label="Ended" tone="neutral" />
                )}
              </View>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={colors.inkSoft} />
              </Pressable>
            </View>

            <Text style={styles.title}>{broadcast.title}</Text>
            <Text style={styles.meta}>
              {formatDateTime(broadcast.createdAt)} · {timeAgo(broadcast.createdAt)}
            </Text>
            <Text style={styles.body}>{broadcast.message}</Text>

            <View style={styles.footerBox}>
              <Ionicons name="megaphone-outline" size={18} color={colors.brandText} />
              <Text style={styles.footerText}>
                Sent by {broadcast.createdBy} to{' '}
                {broadcast.scope === 'campus'
                  ? 'every Luwas user on campus'
                  : `${broadcast.programName ?? broadcast.programCode} students`}
                .
              </Text>
            </View>

            {onEnd && broadcast.active ? (
              <Button
                label="End this announcement"
                icon="stop-circle-outline"
                variant="secondary"
                onPress={onEnd}
                fullWidth
              />
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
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
    maxHeight: '90%',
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.4,
  },
  meta: {
    fontSize: 12,
    color: colors.muted,
    marginTop: -spacing.sm,
  },
  body: {
    fontSize: 15,
    lineHeight: 24,
    color: colors.inkSoft,
  },
  footerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: colors.navySoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  footerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.inkSoft,
  },
});
