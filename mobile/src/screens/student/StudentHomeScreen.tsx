import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { AlertCard } from '../../components/AlertCard';
import { AlertDetailSheet } from '../../components/AlertDetailSheet';
import { BroadcastBanner } from '../../components/BroadcastBanner';
import { BroadcastDetailSheet } from '../../components/BroadcastDetailSheet';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SosCountdown } from '../../components/SosCountdown';
import { Avatar, Card, SectionHeader, ui } from '../../components/ui';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { findProgram } from '../../data/programs';
import { useLocationPermission } from '../../hooks/useLocationPermission';
import { greeting, locationStatusText } from '../../lib/format';
import { canSetEmergencyType } from '../../lib/emergencyType';
import { getLocationSnapshot, manualLocationSnapshot, LocationSnapshot } from '../../lib/location';
import { useResponsive } from '../../lib/responsive';
import { radii, spacing, type Theme } from '../../theme';
import { useTheme } from '../../context/ThemeContext';
import { SavedLocation } from '../../types';
import { ActiveSosCard } from './home/ActiveSosCard';
import { LocationModal } from './home/LocationModal';
import { LocationPermissionCard } from './home/LocationPermissionCard';
import { ManualLocationPicker } from './home/ManualLocationPicker';
import { ProtectionCard } from './home/ProtectionCard';
import { QuickActions } from './home/QuickActions';
import { SilentSosCard } from './home/SilentSosCard';
import { SosButton } from './home/SosButton';


export function StudentHomeScreen({
  onOpenAlerts,
  onOpenProfile,
  onOpenAccessibility,
}: {
  onOpenAlerts: () => void;
  onOpenProfile: () => void;
  onOpenAccessibility: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const {
    user,
    alerts,
    broadcasts,
    activeEmergency,
    prefs,
    connection,
    sendSos,
    cancelAlert,
    setEmergencyType,
    updatePreferences,
    notify,
    shakeAvailable,
    refreshFromServer,
    voiceAvailable,
    voiceListening,
    voicePermissionDenied,
    openVoiceSettings,
  } = useApp();

  const {
    permission,
    requesting: permissionRequesting,
    request: requestPermission,
    check: checkPermission,
  } = useLocationPermission();

  const [showCountdown, setShowCountdown] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [locationVisible, setLocationVisible] = useState(false);
  const [location, setLocation] = useState<LocationSnapshot | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const locationRequest = useRef<Promise<LocationSnapshot> | null>(null);
  const [permissionDismissed, setPermissionDismissed] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [fix, setFix] = useState<LocationSnapshot | null>(null);
  const [fixChecked, setFixChecked] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [broadcastId, setBroadcastId] = useState<string | null>(null);

  const program = findProgram(user?.programCode);
  const firstName = (user?.name ?? '').split(' ')[0];

  const myAlerts = useMemo(() => {
    return alerts
      .filter((alert) => alert.studentIdNumber === user?.idNumber)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [alerts, user?.idNumber]);

  const activeAlert = myAlerts.find((alert) => alert.status !== 'resolved') ?? null;
  const latestResolved = myAlerts.find((alert) => alert.status === 'resolved');
  const detailAlert = alerts.find((alert) => alert.id === detailId) ?? null;
  const cancelTarget = alerts.find((alert) => alert.id === cancelId) ?? null;

  const announcements = useMemo(
    () =>
      broadcasts
        .filter(
          (broadcast) =>
            broadcast.active &&
            broadcast.severity !== 'emergency' &&
            (broadcast.scope === 'campus' || broadcast.programCode === user?.programCode),
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 2),
    [broadcasts, user?.programCode],
  );

  const selectedBroadcast = broadcasts.find((broadcast) => broadcast.id === broadcastId) ?? null;

  const openLocation = async () => {
    setLocationVisible(true);
    setLocationLoading(true);
    const snapshot = await getLocationSnapshot(prefs.manualLocation);
    setLocation(snapshot);
    setLocationLoading(false);
    void checkPermission();
  };

  const refreshFix = useCallback(async () => {
    if (permission?.status !== 'granted') return;
    const snapshot = await getLocationSnapshot(prefs.manualLocation);
    setFix(snapshot);
    setFixChecked(true);
  }, [permission?.status, prefs.manualLocation]);

  useEffect(() => {
    let cancelled = false;
    if (permission?.status !== 'granted') return;

    (async () => {
      const snapshot = await getLocationSnapshot(prefs.manualLocation);
      if (cancelled) return;
      setFix(snapshot);
      setFixChecked(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [permission?.status, prefs.manualLocation]);

  const handleManualLocation = (saved: SavedLocation) => {
    updatePreferences({ manualLocation: saved });
    const snapshot = manualLocationSnapshot(saved);
    setFix(snapshot);
    setFixChecked(true);
    setLocation(snapshot);
    setPickerVisible(false);
    notify(
      `SOS will share ${saved.name} if GPS is unavailable. Turn on GPS for a more precise pin.`,
      'success',
    );
  };

  const locationIssue: 'none' | 'no-fix' | 'manual' =
    permission?.status === 'granted'
      ? fix?.source === 'manual'
        ? 'manual'
        : fixChecked && fix?.source === 'unavailable'
          ? 'no-fix'
          : 'none'
      : 'none';

  const locationStatus = locationStatusText({
    permissionLabel: permission?.label,
    fixSource: fix?.source,
    manualName: prefs.manualLocation?.name,
    fixChecked,
  });

  const handleRequestLocation = async () => {
    const next = await requestPermission();
    if (next.status === 'granted') {
      notify('Location is on. Responders can now see where to find you.', 'success');
    } else if (next.status === 'denied' && !next.canAskAgain) {
      notify(
        'Location is off. Allow it in your device settings so responders can find you.',
        'warning',
      );
    } else if (next.status === 'denied') {
      notify('Location was not enabled. You can turn it on from the card on Home.', 'warning');
    } else if (next.status === 'unavailable') {
      notify('Could not check location access. Try again.', 'warning');
    }
  };

  const toggleSilentSos = (value: boolean) => {
    updatePreferences({ silentSosEnabled: value });
    notify(
      value
        ? 'Shake-to-SOS on. Shake your phone three times to send a silent alert.'
        : 'Shake-to-SOS off. You can still use the SOS button.',
      value ? 'success' : 'info',
    );
  };

  const toggleVoiceSos = (value: boolean) => {
    updatePreferences({ voiceSosEnabled: value });
    notify(
      value
        ? 'Voice SOS on. Say “help” twice within 5 seconds to send a silent alert.'
        : 'Voice SOS off. You can still use the SOS button and shake.',
      value ? 'success' : 'info',
    );
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFromServer();
      notify('Alerts and announcements are up to date.', 'success');
    } catch {
      notify('Could not reach the sync server. Your alert still works offline.', 'warning');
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
              <View style={[styles.programDot, { backgroundColor: program?.color ?? colors.navy }]} />
              <Text style={styles.eyebrow}>
                {program?.short ?? 'STUDENT'} · PWD SAFETY
              </Text>
            </View>
            <Text style={styles.greeting}>
              {greeting()}, {firstName}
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
              background={program?.color ?? colors.navy}
            />
          </Pressable>
        </View>

        <SosButton
          active={Boolean(activeAlert)}
          onPress={() => {
            // Start the permission prompt and first fix during the countdown, while the tap is
            // still a user gesture. This gives slow GPS or browser prompts time to finish.
            locationRequest.current = getLocationSnapshot(prefs.manualLocation);
            setShowCountdown(true);
          }}
        />

        {activeEmergency && !prefs.acknowledgedBroadcastIds.includes(activeEmergency.id) ? (
          <Pressable
            onPress={() => setBroadcastId(activeEmergency.id)}
            accessibilityRole="button"
            accessibilityLabel={`Emergency: ${activeEmergency.title}. Tap for details`}
            style={({ pressed }) => [
              styles.emergencyStrip,
              pressed && styles.emergencyStripPressed,
            ]}
          >
            <Ionicons name="warning" size={16} color={colors.redText} />
            <Text style={styles.emergencyStripText} numberOfLines={1}>
              EMERGENCY · {activeEmergency.title}
            </Text>
            <Ionicons name="chevron-forward" size={15} color={colors.redText} />
          </Pressable>
        ) : null}

        <View style={styles.locationStatusRow}>
          <Ionicons name="location-outline" size={15} color={colors.inkSoft} />
          <Text style={styles.locationStatusText} numberOfLines={2}>
            {locationStatus}
          </Text>
        </View>

        {activeAlert ? (
          <ActiveSosCard
            alert={activeAlert}
            onCancel={() => setCancelId(activeAlert.id)}
            onDetails={() => setDetailId(activeAlert.id)}
            onSetType={(type) => {
              if (canSetEmergencyType(activeAlert, user)) setEmergencyType(activeAlert.id, type);
            }}
          />
        ) : null}

        <QuickActions
          caregiverName={prefs.caregiverName}
          caregiverPhone={prefs.caregiverPhone}
          onOpenLocation={openLocation}
          onOpenAccessibility={onOpenAccessibility}
          notify={notify}
        />

        <View style={styles.moreSection}>
          <SectionHeader title="More tools" />
          <View style={[styles.columns, responsive.isWide && styles.columnsWide]}>
            <View style={[styles.column, responsive.isWide && styles.columnPrimary]}>
              {activeAlert ? null : (
                <ProtectionCard
                  hasActiveAlert={false}
                  live={connection === 'online'}
                  silentEnabled={prefs.silentSosEnabled}
                  permissionLabel={
                    fix?.source === 'manual' ? 'Landmark set' : permission?.label ?? 'Checking…'
                  }
                />
              )}

              {permissionDismissed && locationIssue === 'none' ? null : (
                <LocationPermissionCard
                  permission={permission}
                  requesting={permissionRequesting}
                  locationIssue={locationIssue}
                  manualName={prefs.manualLocation?.name}
                  onRequest={handleRequestLocation}
                  onCheck={() => {
                    void checkPermission();
                  }}
                  onPickLocation={() => setPickerVisible(true)}
                  onDismiss={() => setPermissionDismissed(true)}
                />
              )}

              <SilentSosCard
                enabled={prefs.silentSosEnabled}
                sensorAvailable={shakeAvailable}
                onToggle={toggleSilentSos}
                voiceEnabled={prefs.voiceSosEnabled}
                voiceAvailable={voiceAvailable}
                voiceListening={voiceListening}
                voicePermissionDenied={voicePermissionDenied}
                onVoiceToggle={toggleVoiceSos}
                onOpenVoiceSettings={openVoiceSettings}
              />

            </View>

            <View style={[styles.column, responsive.isWide && styles.columnSecondary]}>
              <View style={styles.announcements}>
                <SectionHeader title="Campus announcements" action="See all" onAction={onOpenAlerts} />
                {announcements.length === 0 ? (
                  <Card style={styles.noAnnouncements}>
                    <Ionicons name="megaphone-outline" size={18} color={colors.muted} />
                    <Text style={styles.noAnnouncementsText}>
                      No announcements right now. Emergency alerts will appear here.
                    </Text>
                  </Card>
                ) : (
                  announcements.map((broadcast) => (
                    <BroadcastBanner
                      key={broadcast.id}
                      broadcast={broadcast}
                      onPress={() => setBroadcastId(broadcast.id)}
                    />
                  ))
                )}
              </View>

              {latestResolved ? (
                <View style={styles.recent}>
                  <SectionHeader title="Recent activity" action="View all" onAction={onOpenAlerts} />
                  <AlertCard
                    alert={latestResolved}
                    perspective="student"
                    onPress={() => setDetailId(latestResolved.id)}
                  />
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>

      <SosCountdown
        visible={showCountdown}
        programName={user?.programName}
        onCancel={() => {
          locationRequest.current = null;
          setShowCountdown(false);
          notify('SOS cancelled. No alert was sent.', 'info');
        }}
        onComplete={() => {
          setShowCountdown(false);
          const pendingLocation =
            locationRequest.current ??
            (locationRequest.current = getLocationSnapshot(prefs.manualLocation));
          locationRequest.current = null;
          void pendingLocation
            .then((snapshot) => sendSos('sos', snapshot))
            .finally(() => {
              void checkPermission();
              void refreshFix();
            });
        }}
      />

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

      <LocationModal
        visible={locationVisible}
        location={location}
        loading={locationLoading}
        permissionLabel={permission?.label ?? 'Checking…'}
        manualName={prefs.manualLocation?.name}
        onClose={() => setLocationVisible(false)}
        onRefresh={openLocation}
        onPickLocation={() => {
          setLocationVisible(false);
          setPickerVisible(true);
        }}
        notify={notify}
      />

      <ManualLocationPicker
        visible={pickerVisible}
        selectedName={prefs.manualLocation?.name}
        onClose={() => setPickerVisible(false)}
        onSelect={handleManualLocation}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  programDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.muted,
  },
  greeting: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  emergencyStrip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.redLine,
    backgroundColor: colors.redSoft,
  },
  emergencyStripPressed: {
    opacity: 0.8,
  },
  emergencyStripText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: colors.redText,
  },
  locationStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  locationStatusText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkSoft,
  },
  moreSection: {
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  announcements: {
    gap: spacing.md,
  },
  noAnnouncements: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  noAnnouncementsText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
  recent: {
    gap: spacing.md,
  },
});
