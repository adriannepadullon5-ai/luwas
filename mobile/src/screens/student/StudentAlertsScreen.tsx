import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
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
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Badge, EmptyState, SectionHeader, SegmentedControl, ui } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { sortAlertsActiveFirst } from '../../lib/sosPresentation';
import { useResponsive } from '../../lib/responsive';
import { spacing, type Theme } from '../../theme';
import { useTheme } from '../../context/ThemeContext';
import { SosAlert } from '../../types';

type Filter = 'all' | 'active' | 'resolved';
type Tab = 'alerts' | 'announcements';

const DAY_MS = 24 * 60 * 60 * 1000;

function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = dayStart(new Date());
  const day = dayStart(date);
  if (day === today) return 'Today';
  if (day === today - DAY_MS) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function groupByDay(
  alerts: SosAlert[],
): { key: string; label: string; earlier: boolean; alerts: SosAlert[] }[] {
  const groups: { key: string; label: string; earlier: boolean; alerts: SosAlert[] }[] = [];
  for (const alert of alerts) {
    const key = dayLabel(alert.createdAt);
    const earlier = dayStart(new Date(alert.createdAt)) < dayStart(new Date());
    const current = groups[groups.length - 1];
    if (current && current.key === key) current.alerts.push(alert);
    else groups.push({ key, label: key, earlier, alerts: [alert] });
  }
  return groups;
}

export function StudentAlertsScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const { user, alerts, broadcasts, prefs, cancelAlert, notify, refreshFromServer } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [tab, setTab] = useState<Tab>('alerts');
  const [refreshing, setRefreshing] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [broadcastId, setBroadcastId] = useState<string | null>(null);

  const myAlerts = useMemo(
    () =>
      sortAlertsActiveFirst(
        alerts.filter((alert) => alert.studentIdNumber === user?.idNumber),
      ),
    [alerts, user?.idNumber],
  );

  const filtered = myAlerts.filter((alert) => {
    if (filter === 'active') return alert.status !== 'resolved';
    if (filter === 'resolved') return alert.status === 'resolved';
    return true;
  });

  const activeCount = myAlerts.filter((alert) => alert.status !== 'resolved').length;
  const resolvedCount = myAlerts.filter((alert) => alert.status === 'resolved').length;
  const groups = useMemo(() => groupByDay(filtered), [filtered]);
  const detailAlert = alerts.find((alert) => alert.id === detailId) ?? null;
  const cancelTarget = alerts.find((alert) => alert.id === cancelId) ?? null;
  const selectedBroadcast = broadcasts.find((broadcast) => broadcast.id === broadcastId) ?? null;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFromServer();
      notify('Your alerts are up to date.', 'success');
    } catch {
      notify('Could not reach the sync server. Your alert still works offline.', 'warning');
    } finally {
      setRefreshing(false);
    }
  };

  const announcements = broadcasts
    .filter(
      (broadcast) =>
        broadcast.scope === 'campus' || broadcast.programCode === user?.programCode,
    )
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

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
            <Text style={styles.eyebrow}>HISTORY & NOTICES</Text>
            <Text style={styles.title}>My alerts</Text>
            <Text style={styles.subtitle}>
              {activeCount > 0
                ? `${activeCount} active · responders can see your latest location`
                : `Your SOS history and campus announcements`}
            </Text>
          </View>
          {activeCount > 0 ? (
            <Badge label={`${activeCount} active`} tone="red" icon="radio-button-on" />
          ) : null}
        </View>

        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'alerts', label: 'Alerts' },
            { value: 'announcements', label: 'Announcements' },
          ]}
        />

        <View style={[styles.columns, responsive.isWide && styles.columnsWide]}>
        <View
          style={[
            styles.column,
            responsive.isWide && styles.columnPrimary,
            tab !== 'alerts' && styles.hidden,
          ]}
        >
        <SegmentedControl<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All (${myAlerts.length})` },
            { value: 'active', label: `Active (${activeCount})` },
            { value: 'resolved', label: `Resolved (${resolvedCount})` },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="shield-checkmark-outline"
            title={filter === 'active' ? 'No active alerts' : 'No alerts yet'}
            message={
              filter === 'active'
                ? 'You are safe. Your active SOS alerts would appear here.'
                : 'When you send an SOS, it will appear here with its status and location.'
            }
          />
        ) : (
          <View style={styles.list}>
            {groups.map((group) => (
              <View key={group.label} style={styles.group}>
                <Text style={styles.groupLabel}>{group.earlier ? 'Earlier' : group.label}</Text>
                {group.alerts.map((alert) => (
                  <AlertCard
                    key={alert.id}
                    alert={alert}
                    perspective="student"
                    onPress={() => setDetailId(alert.id)}
                    onCancel={
                      alert.status !== 'resolved' ? () => setCancelId(alert.id) : undefined
                    }
                  />
                ))}
              </View>
            ))}
          </View>
        )}

        </View>
        <View
          style={[
            styles.column,
            responsive.isWide && styles.columnSecondary,
            tab !== 'announcements' && styles.hidden,
          ]}
        >
        <View style={styles.notices}>
          <SectionHeader title="Announcements" />
          {announcements.length === 0 ? (
            <View style={styles.emptyNotices}>
              <Ionicons name="megaphone-outline" size={18} color={colors.muted} />
              <Text style={styles.emptyNoticesText}>
                No announcements for you right now.
              </Text>
            </View>
          ) : (
            announcements.map((broadcast) => (
              <BroadcastBanner
                key={broadcast.id}
                broadcast={broadcast}
                showInactive
                onPress={() => setBroadcastId(broadcast.id)}
              />
            ))
          )}
        </View>

        <Text style={styles.footnote}>
          Alerts are kept in the app so you can review what happened, even after they are
          resolved.
        </Text>
        </View>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={Boolean(cancelTarget)}
        title="Cancel your SOS?"
        message="Your responders will be told that you are safe. Only cancel if you no longer need help."
        confirmLabel="Yes, I'm safe"
        cancelLabel="Keep alert"
        onConfirm={() => {
          if (cancelTarget) cancelAlert(cancelTarget.id);
          setCancelId(null);
        }}
        onCancel={() => setCancelId(null)}
      />

      <AlertDetailSheet
        alert={detailAlert}
        perspective="student"
        onClose={() => setDetailId(null)}
        onCancel={() => {
          if (detailAlert) {
            setDetailId(null);
            setCancelId(detailAlert.id);
          }
        }}
      />

      <BroadcastDetailSheet
        broadcast={selectedBroadcast}
        onClose={() => setBroadcastId(null)}
      />
    </>
  );
}

const createStyles = ({ colors }: Theme) =>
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
  hidden: {
    display: 'none',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.muted,
  },
  title: {
    fontSize: 27,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 2,
  },
  list: {
    gap: spacing.xl,
  },
  group: {
    gap: spacing.md,
  },
  groupLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.muted,
    textTransform: 'uppercase',
    paddingLeft: 2,
  },
  notices: {
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  emptyNotices: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: spacing.md,
  },
  emptyNoticesText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.muted,
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
