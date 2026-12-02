import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../../components/AppText';
import { AlertCard } from '../../components/AlertCard';
import { AlertDetailSheet } from '../../components/AlertDetailSheet';
import { BroadcastBanner } from '../../components/BroadcastBanner';
import { BroadcastDetailSheet } from '../../components/BroadcastDetailSheet';
import { Avatar, Badge, Button, Card, EmptyState, SectionHeader, ui } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { findProgram } from '../../data/programs';
import { greeting } from '../../lib/format';
import { useResponsive } from '../../lib/responsive';
import { radii, spacing, type Theme } from '../../theme';
import { useTheme } from '../../context/ThemeContext';

export function AdminDashboardScreen({
  onOpenBroadcast,
  onOpenMap,
  onOpenProfile,
}: {
  onOpenBroadcast: () => void;
  onOpenMap: (filter?: 'open' | 'acknowledged' | 'all') => void;
  onOpenProfile: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const {
    user,
    alerts,
    broadcasts,
    connection,
    prefs,
    acknowledgeAlert,
    resolveAlert,
    refreshFromServer,
    notify,
  } = useApp();
  const { alertId } = useLocalSearchParams<{ alertId?: string }>();
  const routeAlertId = typeof alertId === 'string' && alertId ? alertId : null;
  // A tapped SOS notification puts the alert id in the query string. Track manual
  // open/close against that param without writing state from inside an effect.
  const [detailState, setDetailState] = useState({
    id: routeAlertId,
    seenParam: routeAlertId,
  });
  const selectedAlertId = detailState.seenParam === routeAlertId ? detailState.id : routeAlertId;
  const openAlert = (id: string) => setDetailState({ id, seenParam: routeAlertId });
  const closeAlert = () => setDetailState({ id: null, seenParam: routeAlertId });
  const [broadcastId, setBroadcastId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const isCampus = user?.adminLevel === 'campus';
  const program = findProgram(user?.adminProgram);
  const firstName = (user?.name ?? '').split(' ')[0];

  const scopedAlerts = useMemo(() => {
    if (!user) return [];
    const filtered = isCampus
      ? alerts
      : alerts.filter((alert) => alert.programCode === user.adminProgram);
    return [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [alerts, isCampus, user]);

  const queue = useMemo(
    () =>
      scopedAlerts
        .filter((alert) => alert.status !== 'resolved')
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }),
    [scopedAlerts],
  );

  const resolved = scopedAlerts.filter((alert) => alert.status === 'resolved').slice(0, 2);
  const activeCount = scopedAlerts.filter((alert) => alert.status === 'active').length;
  const acknowledgedCount = scopedAlerts.filter(
    (alert) => alert.status === 'acknowledged',
  ).length;
  const resolvedToday = scopedAlerts.filter((alert) => {
    if (alert.status !== 'resolved' || !alert.resolvedAt) return false;
    const resolvedDate = new Date(alert.resolvedAt);
    const today = new Date();
    return (
      resolvedDate.getDate() === today.getDate() &&
      resolvedDate.getMonth() === today.getMonth() &&
      resolvedDate.getFullYear() === today.getFullYear()
    );
  }).length;

  const activeAnnouncements = broadcasts
    .filter(
      (broadcast) =>
        broadcast.active &&
        broadcast.severity !== 'emergency' &&
        (broadcast.scope === 'campus' || broadcast.programCode === user?.adminProgram),
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 2);

  const detailAlert = alerts.find((alert) => alert.id === selectedAlertId) ?? null;
  const selectedBroadcast = broadcasts.find((broadcast) => broadcast.id === broadcastId) ?? null;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFromServer();
      notify('Response queue is up to date.', 'success');
    } catch {
      notify('Could not reach the sync server. Check that it is running.', 'warning');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={[ui.screenContent, styles.content, responsive.content()]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          prefs.liveSync ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.brandText}
              colors={[colors.brandText]}
            />
          ) : undefined
        }
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <View style={styles.eyebrowRow}>
              <Badge
                label={isCampus ? 'Campus-wide' : `${program?.short ?? 'Program'} only`}
                tone={isCampus ? 'red' : 'blue'}
                icon={isCampus ? 'globe-outline' : 'school-outline'}
              />
              <ConnectionBadge connection={connection} />
            </View>
            <Text style={styles.greeting}>
              {greeting()}, {firstName}
            </Text>
            <Text style={styles.subtitle}>
              {isCampus
                ? 'Every program, every active SOS, one response view.'
                : `You only see SOS alerts from ${program?.name ?? 'your program'} students.`}
            </Text>
          </View>
          <Pressable
            onPress={onOpenProfile}
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            hitSlop={8}
          >
            <Avatar
              initials={user?.initials ?? '?'}
              size={46}
              background={isCampus ? colors.red : program?.color ?? colors.navy}
            />
          </Pressable>
        </View>

        <Card style={styles.scopeCard}>
          <View style={styles.scopeIcon}>
            <Ionicons
              name={isCampus ? 'shield-checkmark' : 'school'}
              size={22}
              color={isCampus ? colors.redText : colors.brandText}
            />
          </View>
          <View style={styles.scopeText}>
            <Text style={styles.scopeTitle}>
              {isCampus ? 'Campus Emergency Office' : `${program?.name ?? 'Program'} Office`}
            </Text>
            <Text style={styles.scopeSub}>
              {user?.title} · {user?.idNumber}
            </Text>
          </View>
          <Badge label="On duty" tone="green" icon="radio-button-on" />
        </Card>

        <View style={styles.statsRow}>
          <StatTile
            label="Active"
            value={activeCount}
            tone="red"
            icon="warning-outline"
            onPress={() => onOpenMap('open')}
          />
          <StatTile
            label="Acknowledged"
            value={acknowledgedCount}
            tone="amber"
            icon="shield-half-outline"
            onPress={() => onOpenMap('acknowledged')}
          />
          <StatTile
            label="Resolved today"
            value={resolvedToday}
            tone="green"
            icon="checkmark-done-outline"
            onPress={() => onOpenMap('all')}
          />
        </View>

        <View style={[styles.columns, responsive.isWide && styles.columnsWide]}>
        <View style={[styles.column, responsive.isWide && styles.columnPrimary]}>
        <Pressable
          onPress={onOpenBroadcast}
          accessibilityRole="button"
          accessibilityLabel="Open emergency broadcast"
          style={({ pressed }) => [styles.emergencyCard, pressed && { opacity: 0.88 }]}
        >
          <View style={styles.emergencyIcon}>
            <Ionicons name="warning" size={24} color={colors.white} />
          </View>
          <View style={styles.emergencyText}>
            <Text style={styles.emergencyTitle}>
              {isCampus ? 'Campus-wide emergency' : `${program?.short ?? 'Program'} emergency`}
            </Text>
            <Text style={styles.emergencySub}>
              {isCampus
                ? 'Vibrate every Luwas device and show safety instructions.'
                : `Alert all ${program?.short ?? 'program'} students with a full-screen warning.`}
            </Text>
          </View>
          <View style={styles.emergencyArrow}>
            <Ionicons name="arrow-forward" size={18} color={colors.white} />
          </View>
        </Pressable>

        <View style={styles.section}>
          <SectionHeader
            title="Needs response"
            action={queue.length > 0 ? 'Open map' : undefined}
            onAction={queue.length > 0 ? () => onOpenMap('open') : undefined}
          />
          {queue.length === 0 ? (
            <Card>
              <EmptyState
                icon="shield-checkmark-outline"
                title="No active SOS"
                message={
                  isCampus
                    ? 'All quiet across campus. New SOS alerts will appear here instantly.'
                    : `No active SOS from ${program?.short ?? 'your program'} students right now.`
                }
              />
            </Card>
          ) : (
            <View style={styles.list}>
              {queue.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  perspective="admin"
                  onPress={() => openAlert(alert.id)}
                  onAcknowledge={
                    alert.status === 'active' ? () => acknowledgeAlert(alert.id) : undefined
                  }
                  onResolve={
                    alert.status === 'acknowledged' ? () => resolveAlert(alert.id) : undefined
                  }
                />
              ))}
            </View>
          )}
        </View>
        </View>

        <View style={[styles.column, responsive.isWide && styles.columnSecondary]}>
        {activeAnnouncements.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Active announcements" action="Manage" onAction={onOpenBroadcast} />
            {activeAnnouncements.map((broadcast) => (
              <BroadcastBanner
                key={broadcast.id}
                broadcast={broadcast}
                onPress={() => setBroadcastId(broadcast.id)}
              />
            ))}
          </View>
        ) : null}

        {resolved.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Recently resolved" />
            {resolved.map((alert) => (
              <AlertCard
                key={alert.id}
                alert={alert}
                perspective="admin"
                onPress={() => openAlert(alert.id)}
              />
            ))}
          </View>
        ) : null}

        <Button
          label="Open response map"
          icon="map-outline"
          variant="soft"
          onPress={() => onOpenMap('open')}
          fullWidth
        />
        </View>
        </View>
      </ScrollView>

      <AlertDetailSheet
        alert={detailAlert}
        perspective="admin"
        onClose={closeAlert}
        onAcknowledge={
          detailAlert?.status === 'active'
            ? () => acknowledgeAlert(detailAlert.id)
            : undefined
        }
        onResolve={
          detailAlert && detailAlert.status !== 'resolved'
            ? () => resolveAlert(detailAlert.id)
            : undefined
        }
      />

      <BroadcastDetailSheet
        broadcast={selectedBroadcast}
        onClose={() => setBroadcastId(null)}
      />
    </>
  );
}

function ConnectionBadge({
  connection,
}: {
  connection: 'demo' | 'connecting' | 'online' | 'offline';
}) {
  if (connection === 'online') return <Badge label="Live sync" tone="green" icon="wifi" />;
  if (connection === 'offline') return <Badge label="Offline" tone="red" icon="cloud-offline-outline" />;
  if (connection === 'connecting') return <Badge label="Connecting" tone="amber" icon="sync-outline" />;
  return <Badge label="Demo data" tone="neutral" icon="flask-outline" />;
}

function StatTile({
  label,
  value,
  tone,
  icon,
  onPress,
}: {
  label: string;
  value: number;
  tone: 'red' | 'amber' | 'green';
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const palette = {
    red: { fg: colors.redText, bg: colors.redSoft },
    amber: { fg: colors.amberText, bg: colors.amberSoft },
    green: { fg: colors.greenText, bg: colors.greenSoft },
  }[tone];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [styles.statTile, pressed && onPress ? { opacity: 0.8 } : null]}
    >
      <View style={[styles.statIcon, { backgroundColor: palette.bg }]}>
        <Ionicons name={icon} size={17} color={palette.fg} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  content: {
    paddingTop: spacing.sm,
  },
  columns: {
    gap: spacing.lg,
  },
  columnsWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xl,
  },
  column: {
    flex: 1,
    minWidth: 0,
    gap: spacing.lg,
  },
  columnPrimary: {
    flex: 1.15,
  },
  columnSecondary: {
    flex: 0.85,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  greeting: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
  scopeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  scopeIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeText: {
    flex: 1,
    gap: 2,
  },
  scopeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  scopeSub: {
    fontSize: 11,
    color: colors.muted,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 2,
    ...shadow.card,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
    lineHeight: 27,
    letterSpacing: -0.6,
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.muted,
  },
  emergencyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.red,
    borderRadius: radii.lg,
    padding: spacing.lg,
    ...shadow.raised,
  },
  emergencyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.fillGlassStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyText: {
    flex: 1,
    gap: 2,
  },
  emergencyTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  emergencySub: {
    color: colors.onFillSoft,
    fontSize: 11,
    lineHeight: 16,
  },
  emergencyArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.fillGlassStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    gap: spacing.md,
  },
  list: {
    gap: spacing.md,
  },
});
