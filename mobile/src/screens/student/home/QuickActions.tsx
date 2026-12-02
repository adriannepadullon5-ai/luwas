import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { radii, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';
import { ToastMessage } from '../../../types';

/** Call security, view my location, call trusted contact, accessibility shortcuts. */
export function QuickActions({
  caregiverName,
  caregiverPhone,
  onOpenLocation,
  onOpenAccessibility,
  notify,
}: {
  caregiverName: string;
  caregiverPhone: string;
  onOpenLocation: () => void;
  onOpenAccessibility: () => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <>
        <View style={styles.quickRow}>
          <Pressable
            onPress={() =>
              Linking.openURL('tel:09171000000').catch(() =>
                notify('Calling is not available in this preview.', 'warning'),
              )
            }
            accessibilityRole="button"
            accessibilityLabel="Call campus security"
            style={({ pressed }) => [styles.quickCard, pressed && styles.quickPressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.greenSoft }]}>
              <Ionicons name="call" size={20} color={colors.greenText} />
            </View>
            <Text style={styles.quickTitle}>Call security</Text>
            <Text style={styles.quickSub}>0917 100 0000</Text>
          </Pressable>
          <Pressable
            onPress={onOpenLocation}
            accessibilityRole="button"
            accessibilityLabel="View my location"
            style={({ pressed }) => [styles.quickCard, pressed && styles.quickPressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.blueSoft }]}>
              <Ionicons name="navigate" size={20} color={colors.blueText} />
            </View>
            <Text style={styles.quickTitle}>My location</Text>
            <Text style={styles.quickSub}>See what responders see</Text>
          </Pressable>
        </View>

        <View style={styles.quickRow}>
          <Pressable
            onPress={() => {
              if (!caregiverPhone.trim()) {
                onOpenAccessibility();
                return;
              }
              Linking.openURL(
                `tel:${caregiverPhone.replace(/[^\d+]/g, '')}`,
              ).catch(() => notify('Calling is not available in this preview.', 'warning'));
            }}
            accessibilityRole="button"
            accessibilityLabel={
              caregiverPhone.trim()
                ? `Call ${caregiverName.trim() || 'your emergency contact'}`
                : 'Add a trusted emergency contact'
            }
            style={({ pressed }) => [styles.quickCard, pressed && styles.quickPressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.purpleSoft }]}>
              <Ionicons
                name={caregiverPhone.trim() ? 'people' : 'person-add'}
                size={20}
                color={colors.purpleText}
              />
            </View>
            <Text style={styles.quickTitle}>
              {caregiverPhone.trim()
                ? `Call ${caregiverName.trim().split(' ')[0] || 'contact'}`
                : 'Add contact'}
            </Text>
            <Text style={styles.quickSub}>
              {caregiverPhone.trim()
                ? 'Trusted person responders can call'
                : 'Someone who knows your needs'}
            </Text>
          </Pressable>
          <Pressable
            onPress={onOpenAccessibility}
            accessibilityRole="button"
            accessibilityLabel="Open accessibility settings"
            style={({ pressed }) => [styles.quickCard, pressed && styles.quickPressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.navySoft }]}>
              <Ionicons name="accessibility" size={20} color={colors.brandText} />
            </View>
            <Text style={styles.quickTitle}>Accessibility</Text>
            <Text style={styles.quickSub}>Text, voice, flash alerts</Text>
          </Pressable>
        </View>
    </>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  quickRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  quickCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 4,
    ...shadow.card,
  },
  quickPressed: {
    backgroundColor: colors.bg,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  quickTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.ink,
  },
  quickSub: {
    fontSize: 10.5,
    color: colors.muted,
    lineHeight: 14,
  },
});
