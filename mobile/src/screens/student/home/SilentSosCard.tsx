import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { Badge, Button, Card, Divider } from '../../../components/ui';
import { radii, spacing, type Theme } from '../../../theme';
import { useTheme } from '../../../context/ThemeContext';

/** Toggles for shake and voice silent SOS, with notes when a sensor is missing. */
export function SilentSosCard({
  enabled,
  sensorAvailable,
  onToggle,
  voiceEnabled,
  voiceAvailable,
  voiceListening,
  voicePermissionDenied,
  onVoiceToggle,
  onOpenVoiceSettings,
}: {
  enabled: boolean;
  sensorAvailable: boolean;
  onToggle: (value: boolean) => void;
  voiceEnabled: boolean;
  voiceAvailable: boolean;
  voiceListening: boolean;
  voicePermissionDenied: boolean;
  onVoiceToggle: (value: boolean) => void;
  onOpenVoiceSettings: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Card style={styles.silentCard}>
      <View style={styles.silentRow}>
        <View style={styles.silentIcon}>
          <Ionicons name="phone-portrait-outline" size={21} color={colors.purpleText} />
        </View>
        <View style={styles.silentTextWrap}>
          <View style={styles.silentTitleRow}>
            <Text style={styles.silentTitle}>Silent SOS</Text>
            <Badge label="Shake 3×" tone="purple" />
          </View>
          <Text style={styles.silentBody}>
            Shake your phone three times to alert responders without making a sound.
          </Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={onToggle}
          trackColor={{ false: colors.lineStrong, true: colors.purple }}
          thumbColor={colors.white}
          accessibilityRole="switch"
          accessibilityState={{ checked: enabled }}
          accessibilityLabel="Enable shake to send silent SOS"
        />
      </View>
      {enabled && !sensorAvailable ? (
        <View style={styles.sensorNote}>
          <Ionicons name="information-circle" size={15} color={colors.amberText} />
          <Text style={styles.sensorNoteText}>
            The motion sensor is not available on this device. Use the SOS button
            instead.
          </Text>
        </View>
      ) : null}

      <Divider />

      <View style={styles.silentRow}>
        <View style={[styles.silentIcon, { backgroundColor: colors.greenSoft }]}>
          <Ionicons name="mic-outline" size={21} color={colors.greenText} />
        </View>
        <View style={styles.silentTextWrap}>
          <View style={styles.silentTitleRow}>
            <Text style={styles.silentTitle}>Voice SOS</Text>
            {voiceListening ? (
              <Badge label="Listening" tone="green" icon="mic" />
            ) : (
              <Badge label="Say it twice" tone="neutral" />
            )}
          </View>
          <Text style={styles.silentBody}>
            Say “help”, “sos”, or “tulong” twice in 5 seconds. Works only while
            Luwas is open.
          </Text>
        </View>
        <Switch
          value={voiceEnabled && voiceAvailable}
          onValueChange={onVoiceToggle}
          disabled={!voiceAvailable}
          trackColor={{ false: colors.lineStrong, true: colors.green }}
          thumbColor={colors.white}
          accessibilityRole="switch"
          accessibilityState={{
            checked: voiceEnabled && voiceAvailable,
            disabled: !voiceAvailable,
          }}
          accessibilityLabel="Enable voice-activated silent SOS"
        />
      </View>

      {voiceEnabled && !voiceAvailable ? (
        <View style={styles.sensorNote}>
          <Ionicons name="information-circle" size={15} color={colors.amberText} />
          <Text style={styles.sensorNoteText}>
            Voice recognition is unavailable here. Voice SOS needs a phone with a
            speech service and microphone access.
          </Text>
        </View>
      ) : null}

      {voicePermissionDenied ? (
        <Button
          label="Open microphone settings"
          icon="settings-outline"
          variant="soft"
          compact
          onPress={onOpenVoiceSettings}
        />
      ) : null}
    </Card>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  silentCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  silentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  silentIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  silentTextWrap: {
    flex: 1,
    gap: 3,
  },
  silentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  silentTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  silentBody: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.muted,
  },
  sensorNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.amberSoft,
    borderRadius: radii.sm,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  sensorNoteText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    color: colors.amberText,
  },
});
