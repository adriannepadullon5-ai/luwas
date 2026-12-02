import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { announceToScreenReader } from '../lib/accessibility';
import { connectionBanner } from '../lib/connectionBanner';
import { spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { Text } from './AppText';

/**
 * One persistent strip in the signed-in shell. Live mode must never look healthy while the
 * server is unreachable; demo mode says plainly that the data never leaves this phone.
 */
export function SyncStatusBanner() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { prefs, connection, pendingSosCount } = useApp();
  const banner = connectionBanner({
    liveSync: prefs.liveSync,
    connection,
    pendingSosCount,
  });
  const bannerText = banner?.text;

  useEffect(() => {
    if (bannerText) announceToScreenReader(bannerText);
  }, [bannerText]);

  if (!banner) return null;

  const offline = banner.kind === 'offline';

  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={banner.text}
      style={[styles.strip, offline ? styles.offline : styles.demo]}
    >
      <Ionicons
        name={offline ? 'cloud-offline-outline' : 'information-circle-outline'}
        size={16}
        color={offline ? colors.redText : colors.amberText}
      />
      <Text style={styles.text} numberOfLines={2}>
        {banner.text}
      </Text>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      minHeight: 36,
    },
    offline: {
      backgroundColor: colors.redSoft,
      borderBottomWidth: 1,
      borderBottomColor: colors.redLine,
    },
    demo: {
      backgroundColor: colors.amberSoft,
      borderBottomWidth: 1,
      borderBottomColor: colors.amberLine,
    },
    text: {
      flex: 1,
      fontSize: 11.5,
      lineHeight: 16,
      fontWeight: '700',
      color: colors.ink,
    },
  });
