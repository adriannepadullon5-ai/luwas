import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../../components/AppText';
import { TileMap } from '../../../components/TileMap';
import { Badge, Button, ui } from '../../../components/ui';
import { CAMPUS_CENTER } from '../../../data/seed';
import { formatCoords, mapsUrl } from '../../../lib/geo';
import { LocationSnapshot } from '../../../lib/location';
import { radii, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';
import { ToastMessage } from '../../../types';

/** Bottom sheet showing the student what responders would see if they sent an SOS. */
export function LocationModal({
  visible,
  location,
  loading,
  permissionLabel,
  manualName,
  onClose,
  onRefresh,
  onPickLocation,
  notify,
}: {
  visible: boolean;
  location: LocationSnapshot | null;
  loading: boolean;
  permissionLabel: string;
  manualName?: string;
  onClose: () => void;
  onRefresh: () => void;
  onPickLocation: () => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close location"
        />
        <LocationSheet
          location={location}
          loading={loading}
          permissionLabel={permissionLabel}
          manualName={manualName}
          onClose={onClose}
          onRefresh={onRefresh}
          onPickLocation={onPickLocation}
          onOpenMaps={() => {
            const lat = location?.lat ?? CAMPUS_CENTER.lat;
            const lng = location?.lng ?? CAMPUS_CENTER.lng;
            Linking.openURL(mapsUrl(lat, lng, location?.label)).catch(() =>
              notify('Maps are not available in this preview.', 'warning'),
            );
          }}
        />
      </View>
    </Modal>
  );
}

function LocationSheet({
  location,
  loading,
  permissionLabel,
  manualName,
  onClose,
  onRefresh,
  onPickLocation,
  onOpenMaps,
}: {
  location: LocationSnapshot | null;
  loading: boolean;
  permissionLabel: string;
  manualName?: string;
  onClose: () => void;
  onRefresh: () => void;
  onPickLocation: () => void;
  onOpenMaps: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const hasLocation = Boolean(location && location.source !== 'unavailable');
  const lat = location?.lat ?? CAMPUS_CENTER.lat;
  const lng = location?.lng ?? CAMPUS_CENTER.lng;

  return (
    <View style={[styles.locationSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.sheetGrabber} />
      <View style={styles.sheetHeader}>
        <View>
          <Text style={styles.sheetTitle}>Your location</Text>
          <Text style={styles.sheetSub}>{permissionLabel} · shared only during an SOS</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={24} color={colors.inkSoft} />
        </Pressable>
      </View>

      <View style={styles.mapWrap}>
        {hasLocation ? (
          <TileMap
            lat={lat}
            lng={lng}
            height={210}
            markers={[{ id: 'me', lat, lng, tone: 'blue', selected: true, label: 'You' }]}
          />
        ) : (
          <View style={styles.noLocationBox}>
            <View style={styles.noLocationIcon}>
              <Ionicons name="location-outline" size={20} color={colors.redText} />
            </View>
            <Text style={styles.noLocationTitle}>No location available</Text>
            <Text style={styles.noLocationText}>
              Choose a campus landmark, or allow location access and refresh.
            </Text>
          </View>
        )}
        {loading ? (
          <View style={styles.mapLoading}>
            <ActivityIndicator color={colors.brandText} />
            <Text style={styles.mapLoadingText}>Finding your location…</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.locationInfo}>
        <Ionicons name={hasLocation ? 'location' : 'location-outline'} size={20} color={colors.redText} />
        <View style={styles.locationInfoText}>
          <Text style={styles.locationLabel}>
            {loading ? 'Locating…' : location?.label ?? 'Location not available yet'}
          </Text>
          <Text style={styles.locationCoords}>
            {hasLocation ? formatCoords(lat, lng) : 'No coordinates were shared'}
          </Text>
        </View>
        {location?.source === 'unavailable' ? (
          <Badge label="No fix" tone="red" />
        ) : location?.source === 'last-known' ? (
          <Badge label="Last known" tone="amber" />
        ) : location?.source === 'manual' ? (
          <Badge label="Landmark" tone="amber" />
        ) : (
          <Badge label="GPS" tone="green" />
        )}
      </View>

      {!loading && location?.source === 'manual' ? (
        <View style={styles.permissionNote}>
          <Ionicons name="information-circle-outline" size={17} color={colors.amberText} />
          <Text style={styles.permissionNoteText}>
            GPS is unavailable, so SOS will share this landmark{manualName ? ` (${manualName})` : ''}.
            You can change it or turn on GPS for a more precise pin.
          </Text>
        </View>
      ) : null}

      {!loading && location?.source === 'unavailable' ? (
        <View style={styles.permissionNote}>
          <Ionicons name="information-circle-outline" size={17} color={colors.amberText} />
          <Text style={styles.permissionNoteText}>
            Allow location access in your browser or phone settings, then tap Refresh. If that does
            not work, choose your campus building so responders still know where to go.
          </Text>
        </View>
      ) : null}

      <View style={styles.locationActions}>
        <Button
          label="Refresh"
          icon="refresh"
          variant="secondary"
          onPress={onRefresh}
          loading={loading}
          style={ui.flexOne}
        />
        <Button
          label="Open in Maps"
          icon="open-outline"
          variant="soft"
          onPress={onOpenMaps}
          style={ui.flexOne}
        />
      </View>

      {!loading && location?.source !== 'gps' && location?.source !== 'last-known' ? (
        <Button
          label={location?.source === 'manual' ? 'Change campus landmark' : 'Choose campus landmark'}
          icon="business-outline"
          variant="ghost"
          onPress={onPickLocation}
        />
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  locationSheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  sheetGrabber: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sheetTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  sheetSub: {
    fontSize: 11.5,
    color: colors.muted,
    marginTop: 2,
  },
  mapWrap: {
    position: 'relative',
  },
  noLocationBox: {
    minHeight: 210,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: 4,
  },
  noLocationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noLocationTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
  },
  noLocationText: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.muted,
    textAlign: 'center',
  },
  mapLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.glass,
    borderRadius: radii.lg,
  },
  mapLoadingText: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
  },
  locationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  locationInfoText: {
    flex: 1,
    gap: 2,
  },
  permissionNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.amberSoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  permissionNoteText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.inkSoft,
  },
  locationLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.ink,
  },
  locationCoords: {
    fontSize: 11,
    color: colors.muted,
  },
  locationActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
