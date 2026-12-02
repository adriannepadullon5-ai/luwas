import { Ionicons } from '@expo/vector-icons';
import {
  Slot,
  usePathname,
  useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState, useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { EmergencyOverlay } from './EmergencyOverlay';
import { SyncStatusBanner } from './SyncStatusBanner';
import { TabBar, TabItem } from './TabBar';

const studentTabs: TabItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'alerts', label: 'My alerts', icon: 'notifications-outline', activeIcon: 'notifications' },
  { key: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

const adminTabs: TabItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
  { key: 'map', label: 'Map', icon: 'map-outline', activeIcon: 'map' },
  { key: 'broadcast', label: 'Broadcast', icon: 'megaphone-outline', activeIcon: 'megaphone' },
  { key: 'admin-profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

/**
 * Shared application frame for signed-in users. Renders the active child route,
 * the role's tab bar, the emergency review strip, and the campus-wide alert.
 */
export function RoleShell({ role }: { role: 'student' | 'admin' }) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { activeEmergency, acknowledgeEmergency, prefs, voiceListening } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [reviewEmergencyId, setReviewEmergencyId] = useState<string | null>(null);

  const tabs = role === 'student' ? studentTabs : adminTabs;
  const current = pathname.split('/').filter(Boolean).pop();
  const profileTab = role === 'student' ? 'profile' : 'admin-profile';
  const active = pathname.startsWith('/settings')
    ? profileTab
    : tabs.some((tab) => tab.key === current)
      ? (current as string)
      : tabs[0].key;

  const emergencyAcknowledged = activeEmergency
    ? prefs.acknowledgedBroadcastIds.includes(activeEmergency.id)
    : false;
  const reviewing = activeEmergency
    ? reviewEmergencyId === activeEmergency.id
    : false;
  const showEmergency = activeEmergency
    ? !emergencyAcknowledged || reviewing
    : false;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar style={showEmergency || theme.isDark ? 'light' : 'dark'} />
      <SyncStatusBanner />
      {voiceListening ? (
        <View style={styles.listeningStrip} accessibilityLabel="Voice SOS is listening">
          <Ionicons name="mic" size={15} color={colors.greenText} />
          <Text style={styles.listeningText}>Listening for help</Text>
        </View>
      ) : null}
      {activeEmergency && emergencyAcknowledged && !reviewing ? (
        <Pressable
          onPress={() => setReviewEmergencyId(activeEmergency.id)}
          accessibilityRole="button"
          accessibilityLabel="View active campus emergency"
          style={({ pressed }) => [styles.emergencyStrip, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="warning" size={16} color={colors.white} />
          <Text style={styles.emergencyStripText} numberOfLines={2}>
            {activeEmergency.scope === 'campus' ? 'Campus emergency active' : 'Program emergency active'}:{' '}
            {activeEmergency.title}
          </Text>
          <Text style={styles.emergencyStripAction}>VIEW</Text>
        </Pressable>
      ) : null}
      <View style={styles.screen}>
        <Slot />
      </View>
      <TabBar items={tabs} active={active} onChange={(key) => router.replace(`/${key}`)} />
      <EmergencyOverlay
        broadcast={showEmergency ? activeEmergency : null}
        onAcknowledge={(id) => {
          acknowledgeEmergency(id);
          setReviewEmergencyId(null);
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  screen: {
    flex: 1,
  },
  listeningStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.greenSoft,
    paddingVertical: 6,
  },
  listeningText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: colors.greenText,
  },
  emergencyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.redDark,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  emergencyStripText: {
    flex: 1,
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  emergencyStripAction: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
});
