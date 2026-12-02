import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../../components/AppText';
import { AlertDetailSheet } from '../../components/AlertDetailSheet';
import { EmergencyTypeBadge } from '../../components/EmergencyTypeBadge';
import { TileMap } from '../../components/TileMap';
import { Badge, Button, Card, EmptyState, SectionHeader, SegmentedControl, ui } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { findProgram } from '../../data/programs';
import { alertStatusMeta } from '../../lib/alertStatus';
import { CAMPUS_CENTER } from '../../data/seed';
import { TILE_ATTRIBUTION, TILES_CONFIGURED } from '../../lib/config';
import { formatCoords, mapsUrl } from '../../lib/geo';
import { initialsFrom, timeAgo } from '../../lib/format';
import { useResponsive } from '../../lib/responsive';
import { radii, spacing, type Theme } from '../../theme';
import { useTheme } from '../../context/ThemeContext';
import { SosAlert } from '../../types';

type Mode = 'open' | 'acknowledged' | 'all';

const MODES: Mode[] = ['open', 'acknowledged', 'all'];

export function AdminMapScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const { user, alerts, prefs, acknowledgeAlert, resolveAlert, refreshFromServer, notify } =
    useApp();
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const [mode, setMode] = useState<Mode>(() =>
    MODES.includes(filter as Mode) ? (filter as Mode) : 'open',
  );
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFromServer();
      notify('Response map is up to date.', 'success');
    } catch {
      notify('Could not reach the sync server. Check that it is running.', 'warning');
    } finally {
      setRefreshing(false);
    }
  };

  const isCampus = user?.adminLevel === 'campus';
  const program = findProgram(user?.adminProgram);

  const scoped = useMemo(() => {
    if (!user) return [];
    const filtered = isCampus
      ? alerts
      : alerts.filter((alert) => alert.programCode === user.adminProgram);
    return [...filtered].sort((a, b) => {
      if (a.status !== b.status) {
        if (a.status === 'active') return -1;
        if (b.status === 'active') return 1;
        if (a.status === 'acknowledged') return -1;
        if (b.status === 'acknowledged') return 1;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [alerts, isCampus, user]);

  const visible =
    mode === 'open'
      ? scoped.filter((alert) => alert.status !== 'resolved')
      : mode === 'acknowledged'
        ? scoped.filter((alert) => alert.status === 'acknowledged')
        : scoped;
  const selected = visible.find((alert) => alert.id === selectedId) ?? visible[0] ?? null;
  const detailAlert = alerts.find((alert) => alert.id === detailId) ?? null;
  const selectedHasLocation = selected?.locationSource !== 'unavailable';
  const mappableVisible = visible.filter((alert) => alert.locationSource !== 'unavailable');

  const center = selectedHasLocation && selected
    ? { lat: selected.lat, lng: selected.lng }
    : mappableVisible[0]
      ? { lat: mappableVisible[0].lat, lng: mappableVisible[0].lng }
      : { lat: CAMPUS_CENTER.lat, lng: CAMPUS_CENTER.lng };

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
            <Text style={styles.eyebrow}>RESPONSE MAP</Text>
            <Text style={styles.title}>Live locations</Text>
            <Text style={styles.subtitle}>
              {isCampus
                ? 'All SOS pins across campus.'
                : `${program?.short ?? 'Program'} SOS pins only.`}{' '}
              Tap a pin or an alert to focus.
            </Text>
          </View>
          <Badge
            label={`${visible.length} on map`}
            tone={visible.length > 0 ? 'red' : 'neutral'}
            icon="location"
          />
        </View>

        <SegmentedControl<Mode>
          value={mode}
          onChange={setMode}
          options={[
            {
              value: 'open',
              label: 'Active',
              icon: alertStatusMeta('active').icon,
            },
            {
              value: 'acknowledged',
              label: 'Acknowledged',
              icon: alertStatusMeta('acknowledged').icon,
            },
            { value: 'all', label: 'All statuses', icon: 'layers-outline' },
          ]}
        />

        <View style={[styles.columns, responsive.isWide && styles.columnsWide]}>
        <View style={[styles.column, responsive.isWide && styles.columnPrimary]}>
        <Card padded={false} style={styles.mapCard}>
          <TileMap
            lat={center.lat}
            lng={center.lng}
            height={responsive.isWide ? 460 : 300}
            zoom={17}
            interactive
            markers={mappableVisible.map((alert) => {
              const status = alertStatusMeta(alert.status);
              return {
                id: alert.id,
                lat: alert.lat,
                lng: alert.lng,
                tone: status.tone,
                status: alert.status,
                selected: selected?.id === alert.id,
                label: `${status.label}: ${alert.studentName.split(' ')[0]}`,
              };
            })}
            onMarkerPress={setSelectedId}
            style={styles.map}
          />
          <View style={styles.legend}>
            <Legend
              tone={colors.red}
              icon={alertStatusMeta('active').icon}
              label={alertStatusMeta('active').label}
            />
            <Legend
              tone={colors.amber}
              icon={alertStatusMeta('acknowledged').icon}
              label={alertStatusMeta('acknowledged').label}
            />
            <Legend
              tone={colors.green}
              icon={alertStatusMeta('resolved').icon}
              label={alertStatusMeta('resolved').label}
            />
          </View>
        </Card>
        </View>

        <View style={[styles.column, responsive.isWide && styles.columnSecondary]}>
        {selected ? (
          <Card style={styles.selectedCard}>
            <View style={styles.selectedTop}>
              <View style={styles.selectedIcon}>
                <Text style={styles.selectedInitials}>{initialsFrom(selected.studentName)}</Text>
              </View>
              <View style={styles.selectedText}>
                <Text style={styles.selectedName}>{selected.studentName}</Text>
                <Text style={styles.selectedMeta}>
                  {selected.programCode} · {selected.studentIdNumber} ·{' '}
                  {timeAgo(selected.createdAt)}
                </Text>
              </View>
              <Badge
                label={alertStatusMeta(selected.status).label}
                tone={alertStatusMeta(selected.status).tone}
                icon={alertStatusMeta(selected.status).icon}
              />
            </View>

            <View style={styles.selectedType}>
              <EmergencyTypeBadge type={selected.emergencyType} />
            </View>

            <View style={styles.selectedLocation}>
              <Ionicons name={selectedHasLocation ? 'location' : 'location-outline'} size={16} color={colors.redText} />
              <View style={styles.selectedLocationText}>
                <Text style={styles.selectedLocationLabel}>{selected.locationLabel}</Text>
                <Text style={styles.selectedCoords}>
                  {selectedHasLocation
                    ? formatCoords(selected.lat, selected.lng)
                    : 'No coordinates were shared'}
                </Text>
              </View>
              {selectedHasLocation ? (
                <Pressable
                  onPress={() =>
                    Linking.openURL(mapsUrl(selected.lat, selected.lng, selected.locationLabel)).catch(
                      () => undefined,
                    )
                  }
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Open in maps"
                  style={styles.iconButton}
                >
                  <Ionicons name="open-outline" size={19} color={colors.brandText} />
                </Pressable>
              ) : null}
            </View>

            {selected.locationSource === 'unavailable' ? (
              <View style={styles.locationWarning}>
                <Ionicons name="warning-outline" size={16} color={colors.redText} />
                <Text style={styles.locationWarningText}>
                  No GPS fix was captured. Call the student before sending anyone.
                </Text>
              </View>
            ) : selected.locationSource === 'manual' ? (
              <View style={styles.locationWarning}>
                <Ionicons name="information-circle-outline" size={16} color={colors.amberText} />
                <Text style={styles.locationWarningText}>
                  The student chose this campus landmark because GPS was unavailable. Confirm the
                  exact spot when you reach the building.
                </Text>
              </View>
            ) : null}

            <View style={styles.selectedActions}>
              {selected.status === 'active' ? (
                <Button
                  label="Acknowledge"
                  icon="shield-checkmark-outline"
                  variant="primary"
                  compact
                  onPress={() => acknowledgeAlert(selected.id)}
                  style={ui.flexOne}
                />
              ) : null}
              {selected.status !== 'resolved' ? (
                <Button
                  label="Resolve"
                  icon="checkmark-done"
                  variant="success"
                  compact
                  onPress={() => resolveAlert(selected.id)}
                  style={ui.flexOne}
                />
              ) : null}
              <Button
                label="Details"
                icon="information-circle-outline"
                variant="soft"
                compact
                onPress={() => setDetailId(selected.id)}
                style={ui.flexOne}
              />
            </View>
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon="map-outline"
              title="No pins to show"
              message={
                mode === 'acknowledged'
                  ? 'No SOS alerts are waiting for acknowledgement in this view.'
                  : mode === 'open'
                    ? isCampus
                      ? 'There are no open SOS alerts on campus right now.'
                      : `There are no open SOS alerts for ${program?.short ?? 'your program'} right now.`
                    : 'There are no SOS alerts to show for this scope yet.'
              }
            />
          </Card>
        )}

        <View style={styles.section}>
          <SectionHeader title="Alerts on this map" />
          {visible.length === 0 ? (
            <Text style={styles.emptyListText}>Nothing to list for this filter.</Text>
          ) : (
            <View style={styles.alertsList}>
              {visible.map((alert) => (
                <MapAlertRow
                  key={alert.id}
                  alert={alert}
                  selected={selected?.id === alert.id}
                  onPress={() => setSelectedId(alert.id)}
                />
              ))}
            </View>
          )}
        </View>

        <Text style={styles.footnote}>
          Map pins show the last known location captured when the SOS was sent.{' '}
          {TILES_CONFIGURED
            ? `Tile map ${TILE_ATTRIBUTION}.`
            : 'Map tiles are not configured; coordinates are shown instead.'}
        </Text>
        </View>
        </View>
      </ScrollView>

      <AlertDetailSheet
        alert={detailAlert}
        perspective="admin"
        onClose={() => setDetailId(null)}
        onAcknowledge={
          detailAlert?.status === 'active' ? () => acknowledgeAlert(detailAlert.id) : undefined
        }
        onResolve={
          detailAlert && detailAlert.status !== 'resolved'
            ? () => resolveAlert(detailAlert.id)
            : undefined
        }
      />
    </>
  );
}

function Legend({
  tone,
  icon,
  label,
}: {
  tone: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: tone }]}>
        <Ionicons name={icon} size={10} color={colors.white} />
      </View>
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function MapAlertRow({
  alert,
  selected,
  onPress,
}: {
  alert: SosAlert;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const status = alertStatusMeta(alert.status);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Focus ${alert.studentName} alert`}
      style={({ pressed }) => [
        styles.alertRow,
        selected && styles.alertRowSelected,
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={[styles.alertDot, { backgroundColor: colors[status.tone] }]}>
        <Ionicons name={status.icon} size={11} color={colors.white} />
      </View>
      <View style={styles.alertRowText}>
        <Text style={styles.alertName}>{alert.studentName}</Text>
        <Text style={styles.alertMeta}>
          {alert.programCode} · {alert.locationLabel}
        </Text>
      </View>
      <View style={styles.alertRowRight}>
        <Text style={styles.alertTime}>{timeAgo(alert.createdAt)}</Text>
        <Badge label={status.label} tone={status.tone} icon={status.icon} />
        <EmergencyTypeBadge type={alert.emergencyType} />
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={18}
        color={selected ? colors.brandText : colors.lineStrong}
      />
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
    flex: 1.2,
  },
  columnSecondary: {
    flex: 0.8,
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
  mapCard: {
    overflow: 'hidden',
  },
  map: {
    borderWidth: 0,
    borderRadius: 0,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendText: {
    fontSize: 10.5,
    color: colors.muted,
    fontWeight: '600',
  },
  selectedCard: {
    gap: spacing.md,
  },
  selectedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  selectedIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedInitials: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.brandText,
  },
  selectedText: {
    flex: 1,
    gap: 2,
  },
  selectedName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  selectedMeta: {
    fontSize: 11,
    color: colors.muted,
  },
  selectedType: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  selectedLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedLocationText: {
    flex: 1,
    gap: 2,
  },
  selectedLocationLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  selectedCoords: {
    fontSize: 10.5,
    color: colors.muted,
  },
  locationWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.redSoft,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.redLine,
    padding: spacing.md,
  },
  locationWarningText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.redDeep,
  },
  selectedActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
  },
  alertsList: {
    gap: spacing.sm,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
  },
  alertRowSelected: {
    borderColor: colors.navy,
    backgroundColor: colors.surfaceAlt,
    ...shadow.card,
  },
  alertDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertRowText: {
    flex: 1,
    gap: 1,
  },
  alertName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.ink,
  },
  alertMeta: {
    fontSize: 10.5,
    color: colors.muted,
  },
  alertRowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  alertTime: {
    fontSize: 9.5,
    color: colors.muted,
  },
  emptyListText: {
    fontSize: 12.5,
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  footnote: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.muted,
    textAlign: 'center',
  },
});
