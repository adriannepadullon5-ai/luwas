import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { Button, Card, ui } from '../../../components/ui';
import { LocationPermissionInfo } from '../../../lib/location';
import { radii, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';

/**
 * Shown on the student home screen when location access is missing or when the device cannot
 * produce a fix. The system prompt is triggered by a button, so browsers count it as a user action.
 */
export function LocationPermissionCard({
  permission,
  requesting,
  locationIssue,
  manualName,
  onRequest,
  onCheck,
  onPickLocation,
  onDismiss,
}: {
  permission: LocationPermissionInfo | null;
  requesting: boolean;
  locationIssue: 'none' | 'no-fix' | 'manual';
  manualName?: string;
  onRequest: () => void;
  onCheck: () => void;
  onPickLocation: () => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (!permission) return null;
  if (permission.status === 'granted' && locationIssue === 'none') return null;

  const blocked = permission.status === 'denied' && !permission.canAskAgain;
  const unknown = permission.status === 'unavailable';
  const canOpenSettings = blocked && Platform.OS !== 'web';
  const needsLandmark = permission.status === 'granted';

  let title = 'Turn on location for SOS';
  let message =
    'Responders can find you faster when you send an SOS. Your location is only shared during an SOS.';
  let actionLabel = 'Allow location';
  let actionIcon: keyof typeof Ionicons.glyphMap = 'location';

  if (needsLandmark) {
    const manual = locationIssue === 'manual';
    title = manual ? 'Using a campus landmark' : 'No GPS signal';
    message = manual
      ? `${manualName ?? 'Your chosen landmark'} will be shared if GPS stays unavailable. Choose another building if this is wrong.`
      : 'Your device did not return a location. Choose the building you are in so responders know where to find you.';
    actionLabel = manual ? 'Change building' : 'Choose building';
    actionIcon = 'business-outline';
  } else if (canOpenSettings) {
    title = 'Turn on location in Settings';
    message =
      'Location is off for Luwas. Allow it in Settings so responders can find you when you send an SOS.';
    actionLabel = 'Open settings';
    actionIcon = 'settings-outline';
  } else if (blocked) {
    title = 'Location is blocked';
    message =
      "Location is blocked for this site. Allow it in your browser's site settings, then tap Check again.";
    actionLabel = 'Check again';
    actionIcon = 'refresh';
  } else if (unknown) {
    title = 'Check your location setting';
    message =
      'Luwas could not read your location permission. Check your browser or device settings, then try again.';
    actionLabel = 'Try again';
  }

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.iconCircle}>
          <Ionicons
            name={needsLandmark ? 'business-outline' : 'location-outline'}
            size={21}
            color={colors.amberText}
          />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Button
          label={actionLabel}
          icon={actionIcon}
          loading={requesting}
          onPress={() => {
            if (needsLandmark) {
              onPickLocation();
            } else if (canOpenSettings) {
              Linking.openSettings().catch(() => undefined);
            } else if (blocked) {
              onCheck();
            } else {
              onRequest();
            }
          }}
          style={needsLandmark ? undefined : ui.flexOne}
        />
        {needsLandmark ? null : (
          <Button
            label="Not now"
            variant="ghost"
            onPress={onDismiss}
            style={styles.dismiss}
          />
        )}
      </View>

      {!needsLandmark ? (
        <Pressable
          onPress={onPickLocation}
          accessibilityRole="button"
          accessibilityLabel="Use a campus landmark instead"
          style={styles.landmarkLink}
        >
          <Ionicons name="business-outline" size={16} color={colors.brandText} />
          <Text style={styles.landmarkLinkText}>Use a campus landmark instead</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  card: {
    borderColor: colors.amberLine,
    backgroundColor: colors.amberWash,
    gap: spacing.md,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.1,
  },
  message: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dismiss: {
    minWidth: 90,
  },
  landmarkLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.xs,
  },
  landmarkLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandText,
  },
});
