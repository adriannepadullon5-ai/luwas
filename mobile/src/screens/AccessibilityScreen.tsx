import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Text } from '../components/AppText';
import { Badge, Button, Card, Divider, Field, SectionHeader, ui, SegmentedControl } from '../components/ui';
import { useApp } from '../context/AppContext';
import {
  speak,
  SPEECH_SAMPLE,
  TEXT_SCALE_OPTIONS,
} from '../lib/accessibility';
import { testVibration } from '../lib/haptics';
import { EMERGENCY_SIREN_NOTE, RAISE_ALARM_VOLUME_NOTE } from '../lib/emergencyAlerts';
import { testSiren } from '../lib/sirenAudio';
import {
  disableBackgroundShake,
  enableBackgroundShake,
  getBackgroundShakeCheck,
  isBackgroundShakeSupported,
  openBatteryOptimizationSettings,
  type BackgroundShakeCheck,
} from '../lib/backgroundShake';
import { useResponsive } from '../lib/responsive';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { TextScale, ThemeMode } from '../types';

export function AccessibilityScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const {
    user,
    prefs,
    updatePreferences,
    notify,
    shakeAvailable,
    pushStatus,
    openPushSettings,
    voiceAvailable,
    voiceListening,
    voicePermissionDenied,
    openVoiceSettings,
  } = useApp();

  const isStudent = user?.role === 'student';
  const [bgCheck, setBgCheck] = useState<BackgroundShakeCheck | null>(null);
  const bgSupported = isBackgroundShakeSupported();

  useEffect(() => {
    if (!bgSupported) return;
    let cancelled = false;
    void (async () => {
      const check = await getBackgroundShakeCheck();
      if (!cancelled) setBgCheck(check);
    })();
    return () => {
      cancelled = true;
    };
  }, [bgSupported, prefs.backgroundShakeEnabled]);

  const onBackgroundShakeToggle = async (value: boolean) => {
    if (!value) {
      await disableBackgroundShake();
      updatePreferences({ backgroundShakeEnabled: false });
      notify('Background Silent SOS is off.', 'info');
      setBgCheck(await getBackgroundShakeCheck());
      return;
    }
    updatePreferences({ backgroundShakeEnabled: true });
    const check = await enableBackgroundShake();
    setBgCheck(check);
    if (check.status === 'running') {
      notify('Background Silent SOS is on. Keep the notification on so it can work.', 'success');
    } else {
      notify('Background Silent SOS needs permission before it can run.', 'warning');
    }
  };
  const scaleOption =
    TEXT_SCALE_OPTIONS.find((option) => option.value === prefs.textScale) ??
    TEXT_SCALE_OPTIONS[0];

  const callCaregiver = () => {
    const phone = prefs.caregiverPhone.replace(/[^\d+]/g, '');
    if (!phone) {
      notify('Add an emergency contact number first.', 'warning');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() =>
      notify('Calling is not available in this preview.', 'warning'),
    );
  };

  const resetAccessibility = () => {
    updatePreferences({
      textScale: 'standard',
      highContrastText: false,
      voiceAnnouncements: false,
      themeMode: 'system',
      visualAlerts: true,
      voiceSosEnabled: false,
      reduceMotion: false,
      caregiverName: '',
      caregiverPhone: '',
    });
    notify('Accessibility settings are back to their defaults.', 'info');
  };

  return (
    <ScrollView
      stickyHeaderIndices={[0]}
      contentContainerStyle={[ui.screenContent, styles.content, responsive.content(760)]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={10}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>ACCESSIBILITY</Text>
          <Text style={styles.title}>Make Luwas fit you</Text>
        </View>
      </View>

      <Text style={styles.intro}>
        These settings change how Luwas looks, sounds, and alerts you. They are saved on
        this device.
      </Text>

      <Card style={styles.previewCard}>
        <View style={styles.previewTop}>
          <Badge label="Live preview" tone="navy" icon="eye-outline" />
          <Text style={styles.previewScale}>{scaleOption.label}</Text>
        </View>
        <Text style={styles.previewTitle}>SOS sent</Text>
        <Text style={styles.previewBody}>
          Your program responders have your location. Help is on the way.
        </Text>
        <Text style={styles.previewHint}>This preview updates as you change the settings below.</Text>
      </Card>

      <View style={styles.section}>
        <SectionHeader title="Appearance" />
        <Card style={styles.card}>
          <Text style={styles.settingTitle}>Light or dark mode</Text>
          <Text style={styles.settingSub}>
            Dark mode uses a dark, low-glare screen that is easier on the eyes in dim places. Choose
            System to follow your phone.
          </Text>
          <SegmentedControl<ThemeMode>
            value={prefs.themeMode ?? 'system'}
            onChange={(value) => {
              updatePreferences({ themeMode: value });
              notify(
                value === 'system'
                  ? 'Appearance now follows your phone.'
                  : `${value === 'dark' ? 'Dark' : 'Light'} mode is on.`,
                'success',
              );
            }}
            options={[
              { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
              { value: 'light', label: 'Light', icon: 'sunny-outline' },
              { value: 'dark', label: 'Dark', icon: 'moon-outline' },
            ]}
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Vision" />
        <Card style={styles.card}>
          <Text style={styles.settingTitle}>Text size</Text>
          <Text style={styles.settingSub}>
            Enlarge text across the whole app. Your phone&apos;s system text size still applies
            too.
          </Text>

          <View style={styles.scaleRow}>
            {TEXT_SCALE_OPTIONS.map((option) => {
              const selected = option.value === prefs.textScale;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    updatePreferences({ textScale: option.value as TextScale });
                    notify(`Text size set to ${option.label.toLowerCase()}.`, 'success');
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option.label} text size`}
                  style={({ pressed }) => [
                    styles.scaleOption,
                    selected && styles.scaleOptionSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.scaleSample,
                      { fontSize: Math.round(16 * option.factor) },
                      selected && styles.scaleSampleSelected,
                    ]}
                  >
                    Aa
                  </Text>
                  <Text
                    style={[
                      styles.scaleLabel,
                      selected && styles.scaleLabelSelected,
                    ]}
                    numberOfLines={2}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Divider />

          <ToggleRow
            icon="contrast-outline"
            iconBg={colors.navySoft}
            iconColor={colors.brandText}
            title="High-contrast bold text"
            description="Darken secondary text and make labels heavier for easier reading."
            value={prefs.highContrastText}
            onValueChange={(value) => updatePreferences({ highContrastText: value })}
            accessibilityLabel="High-contrast bold text"
          />

          <Divider />

          <ToggleRow
            icon="volume-high-outline"
            iconBg={colors.greenSoft}
            iconColor={colors.greenText}
            title="Read alerts aloud"
            description="Hear SOS confirmations and campus emergencies with your phone's voice."
            value={prefs.voiceAnnouncements}
            onValueChange={(value) => {
              updatePreferences({ voiceAnnouncements: value });
              if (value) speak(SPEECH_SAMPLE);
            }}
            accessibilityLabel="Read alerts aloud"
          />

          {prefs.voiceAnnouncements ? (
            <Button
              label="Hear a sample"
              icon="play-circle-outline"
              variant="soft"
              compact
              onPress={() => speak(SPEECH_SAMPLE)}
            />
          ) : null}
        </Card>
      </View>

      {isStudent ? (
        <View style={styles.section}>
          <SectionHeader title="Silent SOS" />
          <Card style={styles.card}>
            <ToggleRow
              icon="phone-portrait-outline"
              iconBg={colors.purpleSoft}
              iconColor={colors.purpleText}
              title="Shake to send a silent SOS"
              description="Shake the phone three times to alert responders without making a sound."
              value={prefs.silentSosEnabled}
              onValueChange={(value) => {
                updatePreferences({ silentSosEnabled: value });
                notify(
                  value
                    ? 'Shake-to-SOS on. Shake three times to send a silent alert.'
                    : 'Shake-to-SOS off. The SOS button still works.',
                  value ? 'success' : 'info',
                );
              }}
              accessibilityLabel="Enable shake to send silent SOS"
            />
            {prefs.silentSosEnabled && !shakeAvailable ? (
              <View style={styles.inlineNote}>
                <Ionicons name="information-circle" size={15} color={colors.amberText} />
                <Text style={styles.inlineNoteText}>
                  The motion sensor is unavailable here. Shake-to-SOS works on a physical phone.
                </Text>
              </View>
            ) : null}

            {bgSupported ? (
              <>
                <Divider />
                <ToggleRow
                  icon="shield-checkmark-outline"
                  iconBg={colors.blueSoft}
                  iconColor={colors.blueText}
                  title="Silent SOS when the screen is off"
                  description={"Keeps a notification on, uses more battery, and needs location \"Allow all the time\". Works only on Android."}
                  value={prefs.backgroundShakeEnabled}
                  onValueChange={(value) => void onBackgroundShakeToggle(value)}
                  accessibilityLabel="Enable silent SOS when the screen is off"
                />

                {prefs.backgroundShakeEnabled ? (
                  <View style={styles.bgShakeBox}>
                    <View style={styles.bgShakeStatusRow}>
                      <Text style={styles.bgShakeStatusLabel}>Status</Text>
                      <Badge
                        label={
                          bgCheck?.status === 'running'
                            ? 'Running'
                            : bgCheck?.status === 'needs_permission'
                              ? 'Needs permission'
                              : 'Stopped by the phone'
                        }
                        tone={
                          bgCheck?.status === 'running'
                            ? 'green'
                            : bgCheck?.status === 'needs_permission'
                              ? 'amber'
                              : 'red'
                        }
                        uppercase={false}
                      />
                    </View>

                    <Text style={styles.bgShakeStep}>Notification permission: lets Luwas show the countdown and the on notification.</Text>
                    <Text style={styles.bgShakeStep}>Background location: lets responders get your location even when the app is closed.</Text>
                    <Text style={styles.bgShakeStep}>Battery optimization: turn it off for Luwas so the phone does not stop Silent SOS.</Text>

                    <View style={styles.bgShakeActions}>
                      {bgCheck?.status !== 'running' ? (
                        <Button
                          label="Fix / check again"
                          variant="secondary"
                          onPress={() => void (async () => {
                            const check = await enableBackgroundShake();
                            setBgCheck(check);
                          })()}
                          accessibilityLabel="Check background silent SOS permissions and status"
                        />
                      ) : null}
                      <Button
                        label="Battery settings"
                        variant="ghost"
                        onPress={() => void openBatteryOptimizationSettings()}
                        accessibilityLabel="Open battery optimization settings"
                      />
                    </View>
                  </View>
                ) : null}
              </>
            ) : null}

            <Divider />

            <ToggleRow
              icon="mic-outline"
              iconBg={colors.greenSoft}
              iconColor={colors.greenText}
              title="Voice SOS"
              description="Say “help”, “sos”, or “tulong” twice in 5 seconds while Luwas is open."
              value={prefs.voiceSosEnabled && voiceAvailable}
              disabled={!voiceAvailable}
              onValueChange={(value) => {
                updatePreferences({ voiceSosEnabled: value });
                notify(value ? 'Voice SOS on.' : 'Voice SOS off.', value ? 'success' : 'info');
              }}
              accessibilityLabel="Enable voice-activated silent SOS"
            />
            {prefs.voiceSosEnabled && !voiceAvailable ? (
              <View style={styles.inlineNote}>
                <Ionicons name="information-circle" size={15} color={colors.amberText} />
                <Text style={styles.inlineNoteText}>
                  Voice recognition is unavailable here. Voice SOS needs a speech service and
                  microphone access.
                </Text>
              </View>
            ) : null}
            {voicePermissionDenied ? (
              <Button
                label="Open microphone settings"
                icon="settings-outline"
                variant="soft"
                compact
                onPress={openVoiceSettings}
              />
            ) : null}
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Hearing & alerts" />
        <Card style={styles.card}>
          <ToggleRow
            icon="flash-outline"
            iconBg={colors.amberSoft}
            iconColor={colors.amberText}
            title="Flash the screen"
            description="During a campus emergency, the screen flashes until you acknowledge it. Useful in noisy rooms or when the phone is on silent."
            value={prefs.visualAlerts}
            onValueChange={(value) => updatePreferences({ visualAlerts: value })}
            accessibilityLabel="Flash the screen during emergencies"
          />

          <Divider />

          <ToggleRow
            icon="alarm-outline"
            iconBg={colors.redSoft}
            iconColor={colors.redText}
            title="Emergency siren"
            description={EMERGENCY_SIREN_NOTE}
            value={prefs.sirenEnabled}
            onValueChange={(value) => updatePreferences({ sirenEnabled: value })}
            accessibilityLabel="Emergency siren"
          />

          <Divider />

          <ToggleRow
            icon="volume-high-outline"
            iconBg={colors.redSoft}
            iconColor={colors.redText}
            title="Raise alarm volume"
            description={RAISE_ALARM_VOLUME_NOTE}
            value={prefs.raiseAlarmVolume}
            onValueChange={(value) => updatePreferences({ raiseAlarmVolume: value })}
            accessibilityLabel="Raise alarm volume during emergencies"
          />

          <Divider />

          <View style={styles.settingRow}>
            <View style={[styles.settingIcon, { backgroundColor: colors.redSoft }]}>
              <Ionicons name="alarm-outline" size={19} color={colors.redText} />
            </View>
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Test alarm</Text>
              <Text style={styles.settingSub}>Hear two seconds of the emergency siren.</Text>
            </View>
            <Button
              label="Test alarm"
              variant="soft"
              compact
              onPress={() => {
                testSiren(prefs.raiseAlarmVolume).catch(() => undefined);
                notify('Playing a two-second alarm test.', 'info');
              }}
            />
          </View>

          <Divider />

          <View style={styles.settingRow}>
            <View style={[styles.settingIcon, { backgroundColor: colors.purpleSoft }]}>
              <Ionicons name="phone-portrait" size={19} color={colors.purpleText} />
            </View>
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Test vibration</Text>
              <Text style={styles.settingSub}>
                Check that emergency vibration is strong enough on this phone.
              </Text>
            </View>
            <Button
              label="Test"
              variant="soft"
              compact
              onPress={() => {
                testVibration();
                notify('Test vibration sent.', 'info');
              }}
            />
          </View>

          <Divider />

          <View style={styles.pushRow}>
            <View style={styles.pushRowTop}>
              <View style={[styles.settingIcon, { backgroundColor: colors.redSoft }]}>
                <Ionicons name="notifications-outline" size={19} color={colors.redText} />
              </View>
              <View style={styles.pushRowText}>
                <Text style={styles.settingTitle}>Push notifications</Text>
                <Badge
                  label={pushStatus}
                  tone={pushStatus === 'On' ? 'green' : pushStatus === 'Off: blocked' ? 'red' : 'neutral'}
                  icon={pushStatus === 'On' ? 'checkmark-circle' : 'notifications-off-outline'}
                  uppercase={false}
                />
              </View>
            </View>
            <Text style={styles.settingSub}>
              {pushStatus === 'On'
                ? 'Alerts can reach this phone even when Luwas is closed.'
                : 'Push is not available in this version of the app.'}
            </Text>

            {pushStatus === 'Off: blocked' ? (
              <Button
                label="Open notification settings"
                icon="settings-outline"
                variant="soft"
                compact
                onPress={openPushSettings}
              />
            ) : null}
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Motion" />
        <Card style={styles.card}>
          <ToggleRow
            icon="pause-circle-outline"
            iconBg={colors.blueSoft}
            iconColor={colors.blueText}
            title="Reduce motion"
            description="Stops pulsing rings, sliding toasts, and flashing. Text and vibration alerts still work."
            value={prefs.reduceMotion}
            onValueChange={(value) => updatePreferences({ reduceMotion: value })}
            accessibilityLabel="Reduce motion"
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Trusted emergency contact" />
        <Card style={styles.card}>
          <Text style={styles.settingSub}>
            This person is shown to responders with your SOS so they can call someone who
            knows how to support you.
          </Text>

          <Field
            label="Contact name"
            value={prefs.caregiverName}
            onChangeText={(value) => updatePreferences({ caregiverName: value })}
            placeholder="e.g. Rosa Santos (mother)"
            autoCapitalize="words"
            helper="Relationship is optional. Example: mother, guardian, caregiver."
          />

          <Field
            label="Contact number"
            value={prefs.caregiverPhone}
            onChangeText={(value) => updatePreferences({ caregiverPhone: value })}
            placeholder="e.g. +63 917 000 0000"
            keyboardType="phone-pad"
            helper="Responders will see this number during an SOS."
          />

          {prefs.caregiverPhone.trim() ? (
            <Button
              label={`Call ${prefs.caregiverName.trim() || 'emergency contact'}`}
              icon="call-outline"
              variant="success"
              compact
              onPress={callCaregiver}
            />
          ) : null}
        </Card>
      </View>

      {isStudent ? (
        <View style={styles.section}>
          <SectionHeader title="SOS trigger" />
          <Card style={styles.card}>
            <ToggleRow
              icon="phone-portrait-outline"
              iconBg={colors.purpleSoft}
              iconColor={colors.purpleText}
              title="Shake for silent SOS"
              description="Shake the phone three times to send a silent alert. The big SOS button always works too."
              value={prefs.silentSosEnabled}
              onValueChange={(value) => {
                updatePreferences({ silentSosEnabled: value });
                notify(
                  value
                    ? 'Shake-to-SOS enabled.'
                    : 'Shake-to-SOS disabled. The SOS button still works.',
                  value ? 'success' : 'info',
                );
              }}
              accessibilityLabel="Shake for silent SOS"
            />

            {prefs.silentSosEnabled && !shakeAvailable ? (
              <View style={styles.inlineNote}>
                <Ionicons name="information-circle" size={15} color={colors.amberText} />
                <Text style={styles.inlineNoteText}>
                  The motion sensor is unavailable here. Shake-to-SOS will work on a
                  physical phone.
                </Text>
              </View>
            ) : null}

            <Divider />

            {voiceAvailable ? (
              <ToggleRow
                icon="mic-outline"
                iconBg={colors.greenSoft}
                iconColor={colors.greenText}
                title="Voice SOS"
                description="Say “help”, “sos”, or “tulong” twice within 5 seconds. This listens only while Luwas is open and turns off if microphone access is denied."
                value={prefs.voiceSosEnabled}
                onValueChange={(value) => {
                  updatePreferences({ voiceSosEnabled: value });
                  notify(
                    value
                      ? 'Voice SOS on. Say the help phrase twice within 5 seconds.'
                      : 'Voice SOS off.',
                    value ? 'success' : 'info',
                  );
                }}
                accessibilityLabel="Enable voice-activated silent SOS"
              />
            ) : (
              <View style={styles.settingRow}>
                <View style={[styles.settingIcon, { backgroundColor: colors.greenSoft }]}>
                  <Ionicons name="mic-off-outline" size={19} color={colors.greenText} />
                </View>
                <View style={styles.settingText}>
                  <Text style={styles.settingTitle}>Voice SOS</Text>
                  <Text style={styles.settingSub}>
                    Requires a phone with speech recognition. It is unavailable in this
                    preview.
                  </Text>
                </View>
                <Badge label="Unavailable" tone="neutral" />
              </View>
            )}

            {voiceListening ? (
              <View style={styles.inlineNote}>
                <Ionicons name="mic" size={15} color={colors.greenText} />
                <Text style={styles.inlineNoteText}>Listening for a help phrase.</Text>
              </View>
            ) : null}

            {voicePermissionDenied ? (
              <Button
                label="Open microphone settings"
                icon="settings-outline"
                variant="soft"
                compact
                onPress={openVoiceSettings}
              />
            ) : null}
          </Card>
        </View>
      ) : null}

      <Card style={styles.systemCard}>
        <Ionicons name="settings-outline" size={18} color={colors.brandText} />
        <Text style={styles.systemText}>
          Luwas also follows your phone&apos;s system text size and reduce-motion settings. If
          you use a screen reader, every control has a spoken label.
        </Text>
      </Card>

      <Button
        label="Reset accessibility settings"
        icon="refresh-outline"
        variant="secondary"
        onPress={resetAccessibility}
        fullWidth
      />

      <Text style={styles.footer}>
        Accessibility settings are stored only on this device. They do not change your
        responders or program.
      </Text>
    </ScrollView>
  );
}

function ToggleRow({
  icon,
  iconBg,
  iconColor,
  title,
  description,
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  title: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.settingRow}>
      <View style={[styles.settingIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={19} color={iconColor} />
      </View>
      <View style={styles.settingText}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSub}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.lineStrong, true: colors.green }}
        thumbColor={colors.white}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  content: {
    paddingTop: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    // Sticky: opaque, full-width bar so content scrolls underneath it.
    marginHorizontal: -spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    zIndex: 10,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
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
  intro: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkSoft,
  },
  previewCard: {
    gap: spacing.sm,
    backgroundColor: colors.hero,
    borderColor: colors.navy,
  },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  previewScale: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.onFillMuted,
    textTransform: 'uppercase',
  },
  previewTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: -0.3,
  },
  previewBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.onFillSoft,
  },
  previewHint: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.onFillFaint,
  },
  section: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
  },
  scaleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  scaleOption: {
    flex: 1,
    minHeight: 76,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
  },
  scaleOptionSelected: {
    borderColor: colors.navy,
    backgroundColor: colors.navySoft,
  },
  scaleSample: {
    fontWeight: '800',
    color: colors.inkSoft,
  },
  scaleSampleSelected: {
    color: colors.brandText,
  },
  scaleLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.muted,
    textAlign: 'center',
  },
  scaleLabelSelected: {
    color: colors.brandText,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  settingIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingText: {
    flex: 1,
    gap: 2,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  settingSub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.muted,
  },
  pushRow: {
    gap: spacing.sm,
  },
  pushRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pushRowText: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  inlineNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.amberSoft,
    borderRadius: radii.sm,
    padding: spacing.sm,
    marginLeft: 50,
  },
  inlineNoteText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.amberText,
  },
  bgShakeBox: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  bgShakeStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  bgShakeStatusLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  bgShakeStep: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  bgShakeActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  systemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.navySoft,
    borderColor: colors.navySoft,
  },
  systemText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  footer: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.muted,
    textAlign: 'center',
  },
});
