import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Text } from '../components/AppText';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  Field,
  InfoRow,
  SectionHeader,
  SegmentedControl,
  ui,
} from '../components/ui';
import { useApp } from '../context/AppContext';
import { findProgram } from '../data/programs';
import { formatCheckTime, ServerCheck } from '../lib/connectionMessages';
import { testVibration } from '../lib/haptics';
import { checkServerDetailed } from '../lib/serverCheck';
import { shouldShowTestPush } from '../lib/pushStatus';
import AlarmPlayer from '../../modules/alarm-player';
import { useResponsive } from '../lib/responsive';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { ConnectionStatus, ThemeMode } from '../types';

export function ProfileScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const {
    user,
    prefs,
    connection,
    updatePreferences,
    connectLive,
    disconnectLive,
    refreshFromServer,
    resetDemo,
    logout,
    notify,
    shakeAvailable,
    pushPermissionDenied,
    pushStatus,
    pushDetail,
    openPushSettings,
    sendTestNotification,
    sendEmergencyTestNotification,
    voiceAvailable,
    voiceListening,
    voicePermissionDenied,
    openVoiceSettings,
  } = useApp();

  const [serverUrl, setServerUrl] = useState(prefs.serverUrl);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<ServerCheck | null>(null);
  const [advancedVisible, setAdvancedVisible] = useState(false);
  const [resetVisible, setResetVisible] = useState(false);
  const [pushTesting, setPushTesting] = useState(false);
  const [emergencyPushTesting, setEmergencyPushTesting] = useState(false);
  const [pushDetailOpen, setPushDetailOpen] = useState(false);
  const [dndAccessGranted, setDndAccessGranted] = useState<boolean | null>(() => {
    if (Platform.OS !== 'android') return null;
    try {
      return AlarmPlayer.isNotificationPolicyAccessGranted();
    } catch {
      return null;
    }
  });

  const isStudent = user?.role === 'student';
  const program = findProgram(user?.programCode ?? user?.adminProgram);
  const accent = user?.role === 'admin' && user.adminLevel === 'campus'
    ? colors.redDark
    : program?.color ?? colors.navy;

  const connect = async () => {
    setBusy(true);
    const result = await connectLive(serverUrl);
    setCheck({ reachable: result.ok, detail: result.detail, checkedAt: Date.now() });
    setBusy(false);
  };

  const testConnection = async () => {
    setBusy(true);
    setCheck(await checkServerDetailed(serverUrl));
    setBusy(false);
  };

  const syncNow = async () => {
    setBusy(true);
    try {
      await refreshFromServer();
      notify('State synced from the campus server.', 'success');
    } catch {
      notify('Could not reach the sync server. Check that it is running.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={[ui.screenContent, styles.content, responsive.content(760)]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>ACCOUNT</Text>
          <Text style={styles.title}>Profile & settings</Text>
        </View>

        <Card style={styles.identityCard}>
          <View style={styles.identityTop}>
            <Avatar initials={user?.initials ?? '?'} size={64} background={accent} />
            <View style={styles.identityText}>
              <Text style={styles.name}>{user?.name}</Text>
              <View style={styles.badgeRow}>
                <Badge
                  label={isStudent ? 'Student' : user?.adminLevel === 'campus' ? 'Campus admin' : 'Program admin'}
                  tone={isStudent ? 'blue' : user?.adminLevel === 'campus' ? 'red' : 'navy'}
                  icon={isStudent ? 'school-outline' : 'shield-checkmark-outline'}
                />
                {user?.disability ? (
                  <Badge label={user.disability} tone="purple" icon="accessibility-outline" />
                ) : null}
              </View>
            </View>
          </View>

          <Divider />

          <View style={styles.infoList}>
            <InfoRow icon="id-card-outline" label="School ID" value={user?.idNumber ?? '—'} />
            <InfoRow
              icon={isStudent ? 'school-outline' : 'briefcase-outline'}
              label={isStudent ? 'Program' : 'Role'}
              value={isStudent ? user?.programName ?? '—' : user?.title ?? '—'}
            />
            {!isStudent ? (
              <InfoRow
                icon="shield-outline"
                label="Scope"
                value={
                  user?.adminLevel === 'campus'
                    ? 'All programs · campus-wide'
                    : `${program?.name ?? 'Program'} only`
                }
              />
            ) : null}
            <InfoRow icon="call-outline" label="Contact" value={user?.contact ?? '—'} />
          </View>
        </Card>

        {!isStudent ? (
          <View style={styles.scopeNote}>
            <Ionicons
              name={user?.adminLevel === 'campus' ? 'globe-outline' : 'lock-closed-outline'}
              size={18}
              color={user?.adminLevel === 'campus' ? colors.redText : colors.brandText}
            />
            <Text style={styles.scopeNoteText}>
              {user?.adminLevel === 'campus'
                ? 'You can see alerts from every program and send campus-wide emergencies.'
                : `You only see alerts and send announcements for ${program?.name ?? 'your program'}.`}
            </Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionHeader title="Appearance" />
          <Card>
            <SegmentedControl<ThemeMode>
              value={prefs.themeMode ?? 'system'}
              onChange={(value) => updatePreferences({ themeMode: value })}
              options={[
                { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
                { value: 'light', label: 'Light', icon: 'sunny-outline' },
                { value: 'dark', label: 'Dark', icon: 'moon-outline' },
              ]}
            />
          </Card>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Accessibility" />
          <Card style={styles.settingsCard}>
            <Pressable
              onPress={() => router.push('/settings/accessibility')}
              accessibilityRole="button"
              accessibilityLabel="Open accessibility settings"
              style={({ pressed }) => [styles.settingRow, pressed && styles.settingRowPressed]}
            >
              <View style={[styles.settingIcon, { backgroundColor: colors.blueSoft }]}>
                <Ionicons name="accessibility" size={19} color={colors.blueText} />
              </View>
              <View style={styles.settingText}>
                <Text style={styles.settingTitle}>Accessibility settings</Text>
                <Text style={styles.settingSub}>
                  Text size, contrast, voice alerts, screen flashing, and a trusted
                  emergency contact.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>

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
                    tone={pushStatus === 'On' ? 'green' : pushPermissionDenied ? 'red' : 'neutral'}
                    icon={pushStatus === 'On' ? 'checkmark-circle' : 'notifications-off-outline'}
                    uppercase={false}
                  />
                </View>
              </View>
              <Text style={styles.settingSub}>
                {pushStatus === 'On'
                  ? 'Live alerts are delivered to this device through push notifications.'
                  : pushStatus === 'Off: blocked'
                    ? 'Notifications are blocked. Allow alerts from this app in your device settings.'
                    : pushStatus === 'Could not turn on'
                      ? 'We could not turn on push notifications for this device.'
                      : 'Push is not available in this version of the app.'}
              </Text>

              {pushStatus === 'Off: blocked' ? (
                <Button
                  label="Open settings"
                  icon="settings-outline"
                  variant="soft"
                  compact
                  onPress={openPushSettings}
                />
              ) : null}

              {shouldShowTestPush(pushStatus, prefs.liveSync) ? (
                <Button
                  label="Send test notification"
                  icon="paper-plane-outline"
                  variant="soft"
                  compact
                  loading={pushTesting}
                  onPress={async () => {
                    setPushTesting(true);
                    try {
                      await sendTestNotification();
                    } finally {
                      setPushTesting(false);
                    }
                  }}
                />
              ) : null}

              {shouldShowTestPush(pushStatus, prefs.liveSync) ? (
                <Button
                  label="Test emergency alert"
                  icon="warning-outline"
                  variant="danger"
                  compact
                  loading={emergencyPushTesting}
                  onPress={async () => {
                    setEmergencyPushTesting(true);
                    try {
                      await sendEmergencyTestNotification();
                    } finally {
                      setEmergencyPushTesting(false);
                    }
                  }}
                />
              ) : null}

              {(__DEV__ || user?.role === 'admin') ? (
                <Pressable
                  onPress={() => setPushDetailOpen((visible) => !visible)}
                  accessibilityRole="button"
                  accessibilityLabel="Push notifications details"
                  style={({ pressed }) => [styles.detailsToggle, pressed && styles.settingRowPressed]}
                >
                  <Text style={styles.detailsToggleText}>Details</Text>
                  <Ionicons
                    name={pushDetailOpen ? 'chevron-up-outline' : 'chevron-forward-outline'}
                    size={16}
                    color={colors.muted}
                  />
                </Pressable>
              ) : null}
              {pushDetailOpen ? <Text style={styles.settingSub}>{pushDetail}</Text> : null}

              {Platform.OS === 'android' ? (
                <View style={styles.dndBox}>
                  <Text style={styles.settingSub}>
                    Allow Luwas to alert you even in silent or Do Not Disturb mode.
                  </Text>
                  <Text style={styles.settingSub}>
                    DND access: {dndAccessGranted === true ? 'Granted' : dndAccessGranted === false ? 'Not granted' : 'Unknown'}
                  </Text>
                  {dndAccessGranted !== true ? (
                    <Button
                      label="Allow DND access"
                      icon="notifications-outline"
                      variant="soft"
                      compact
                      onPress={() => {
                        void Linking.sendIntent('android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS').catch(() => {
                          void Linking.openSettings();
                        });
                      }}
                    />
                  ) : null}
                  <Button
                    label="Check DND access"
                    icon="refresh-outline"
                    variant="ghost"
                    compact
                    onPress={() => {
                      try {
                        setDndAccessGranted(AlarmPlayer.isNotificationPolicyAccessGranted());
                      } catch {
                        setDndAccessGranted(null);
                      }
                    }}
                  />
                  {dndAccessGranted !== true ? (
                    <Text style={styles.settingSub}>
                      Emergency vibration/sound in silent or Do Not Disturb mode needs this access. It is not confirmed until access is granted.
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            <Divider />

            {isStudent ? (
              <>
                <View style={styles.settingRow}>
                  <View style={[styles.settingIcon, { backgroundColor: colors.purpleSoft }]}>
                    <Ionicons name="phone-portrait-outline" size={19} color={colors.purpleText} />
                  </View>
                  <View style={styles.settingText}>
                    <Text style={styles.settingTitle}>Silent SOS by shaking</Text>
                    <Text style={styles.settingSub}>
                      Shake three times to alert responders without sound.
                    </Text>
                  </View>
                  <Switch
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
                    trackColor={{ false: colors.lineStrong, true: colors.purple }}
                    thumbColor={colors.white}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: prefs.silentSosEnabled }}
                    accessibilityLabel="Enable shake to send silent SOS"
                  />
                </View>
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

                <View style={styles.settingRow}>
                  <View style={[styles.settingIcon, { backgroundColor: colors.greenSoft }]}>
                    <Ionicons name="mic-outline" size={19} color={colors.greenText} />
                  </View>
                  <View style={styles.settingText}>
                    <View style={styles.statusTitleRow}>
                      <Text style={styles.settingTitle}>Voice SOS</Text>
                      {voiceListening ? <Badge label="Listening" tone="green" icon="mic" /> : null}
                    </View>
                    <Text style={styles.settingSub}>
                      Say “help” twice within 5 seconds. Only while the app is open; it
                      turns off if microphone access is denied.
                    </Text>
                  </View>
                  <Switch
                    value={prefs.voiceSosEnabled && voiceAvailable}
                    onValueChange={(value) => {
                      updatePreferences({ voiceSosEnabled: value });
                      notify(value ? 'Voice SOS on.' : 'Voice SOS off.', value ? 'success' : 'info');
                    }}
                    disabled={!voiceAvailable}
                    trackColor={{ false: colors.lineStrong, true: colors.green }}
                    thumbColor={colors.white}
                    accessibilityRole="switch"
                    accessibilityState={{
                      checked: prefs.voiceSosEnabled && voiceAvailable,
                      disabled: !voiceAvailable,
                    }}
                    accessibilityLabel="Enable voice-activated silent SOS"
                  />
                </View>

                {voicePermissionDenied ? (
                  <Button
                    label="Open microphone settings"
                    icon="settings-outline"
                    variant="soft"
                    compact
                    onPress={openVoiceSettings}
                  />
                ) : null}
                <Divider />
              </>
            ) : null}

            <View style={styles.settingRow}>
              <View style={[styles.settingIcon, { backgroundColor: colors.greenSoft }]}>
                <Ionicons name="phone-portrait" size={19} color={colors.greenText} />
              </View>
              <View style={styles.settingText}>
                <Text style={styles.settingTitle}>Test vibration</Text>
                <Text style={styles.settingSub}>
                  Check that emergency vibration works on this device.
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

          </Card>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Campus sync" />
          <Card style={styles.syncCard}>
            {isStudent ? (
              <View style={styles.studentSyncWrap}>
                <ConnectionPill connection={connection} />
              </View>
            ) : (
              <>
                <View style={styles.syncHeader}>
                  <View style={styles.syncTitleWrap}>
                    <Text style={styles.syncTitle}>Live sync server</Text>
                    <Text style={styles.syncSub}>
                      Share SOS alerts between phones and admins on the same network.
                    </Text>
                  </View>
                  <ConnectionPill connection={connection} />
                </View>

                <Pressable
                  onPress={() => setAdvancedVisible((visible) => !visible)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: advancedVisible }}
                  accessibilityLabel={
                    advancedVisible
                      ? 'Hide advanced campus sync settings'
                      : 'Show advanced campus sync settings'
                  }
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.advancedToggle,
                    pressed && styles.settingRowPressed,
                  ]}
                >
                  <View style={styles.advancedToggleText}>
                    <Text style={styles.advancedTitle}>Advanced</Text>
                    <Text style={styles.syncSub}>Server address and sync controls</Text>
                  </View>
                  <Ionicons
                    name={advancedVisible ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                  />
                </Pressable>

                {advancedVisible ? (
                  <View style={styles.advancedContent}>
                    <Field
                      label="Server address"
                      value={serverUrl}
                      onChangeText={setServerUrl}
                      onBlur={() => updatePreferences({ serverUrl })}
                      placeholder="http://192.168.1.10:8787"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      helper="On a physical phone, use your computer's LAN IP. Web preview can use localhost."
                    />

                    <Button
                      label="Test connection"
                      icon="wifi"
                      variant="soft"
                      compact
                      onPress={testConnection}
                      loading={busy}
                      disabled={!serverUrl.trim()}
                    />

                    {check ? (
                      <View style={styles.checkRow}>
                        <Ionicons
                          name={check.reachable ? 'checkmark-circle' : 'alert-circle-outline'}
                          size={15}
                          color={check.reachable ? colors.greenText : colors.redText}
                        />
                        <Text style={[styles.checkText, { color: check.reachable ? colors.greenText : colors.redText }]}>
                          {check.reachable ? 'Reachable' : 'Not reachable'} · {check.detail} ·{' '}
                          {formatCheckTime(check.checkedAt)}
                        </Text>
                      </View>
                    ) : null}

                    {prefs.liveSync ? (
                      <View style={styles.syncActions}>
                        <Button
                          label="Sync now"
                          icon="refresh"
                          variant="secondary"
                          compact
                          loading={busy}
                          onPress={syncNow}
                          style={ui.flexOne}
                        />
                        <Button
                          label="Go offline"
                          icon="cloud-offline-outline"
                          variant="soft"
                          compact
                          onPress={disconnectLive}
                          style={ui.flexOne}
                        />
                      </View>
                    ) : (
                      <Button
                        label="Connect & enable live sync"
                        icon="wifi"
                        onPress={connect}
                        loading={busy}
                        fullWidth
                        disabled={!serverUrl.trim()}
                      />
                    )}

                    <View style={styles.syncNote}>
                      <Ionicons name="information-circle-outline" size={15} color={colors.muted} />
                      <Text style={styles.syncNoteText}>
                        Demo mode keeps everything on this device. To use live sync, sign in while
                        the server at <Text style={styles.mono}>/server</Text> is reachable; the
                        one-time code appears in the server console.
                      </Text>
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </Card>
        </View>

        <View style={styles.section}>
          <SectionHeader title="About Luwas" />
          <Card style={styles.aboutCard}>
            <View style={styles.aboutRow}>
              <View style={styles.brandMark}>
                <Ionicons name="shield-checkmark" size={20} color={colors.white} />
              </View>
              <View style={styles.aboutText}>
                <Text style={styles.aboutTitle}>Luwas · Campus SOS</Text>
                <Text style={styles.aboutSub}>Capstone prototype · version 1.0.0</Text>
              </View>
            </View>

            <View style={styles.aboutPoints}>
              <AboutPoint
                icon="shield-outline"
                text="Built for PWD students: large controls, short flows, and a silent SOS option."
              />
              <AboutPoint
                icon="location-outline"
                text="Location is attached only when an SOS is sent or refreshed in the location sheet."
              />
              <AboutPoint
                icon="lock-closed-outline"
                text="Prototype uses a mock registrar directory. Replace it with the school's API before deployment."
              />
              <AboutPoint
                icon="warning-outline"
                text="Not a replacement for 911. Push delivery is not verified; keep the app open during drills."
              />
            </View>

            <Divider />

            <View style={styles.dangerRow}>
              <Button
                label="Reset demo"
                icon="refresh-circle-outline"
                variant="secondary"
                compact
                onPress={() => setResetVisible(true)}
                style={ui.flexOne}
              />
              <Button
                label="Sign out"
                icon="log-out-outline"
                variant="danger"
                compact
                onPress={logout}
                style={ui.flexOne}
              />
            </View>
          </Card>
        </View>

        <Text style={styles.footer}>
          Luwas means “save” or “rescue” in Cebuano. Made for the capstone defense.
        </Text>
      </ScrollView>

      <ConfirmDialog
        visible={resetVisible}
        title="Reset demo data?"
        message="This clears demo alerts, announcements, and saved preferences on this device. You will be signed out. To reset the server too, run npm run reset-demo in /server."
        confirmLabel="Reset everything"
        cancelLabel="Cancel"
        onConfirm={() => {
          setResetVisible(false);
          void resetDemo();
        }}
        onCancel={() => setResetVisible(false)}
      />
    </>
  );
}

function ConnectionPill({ connection }: { connection: ConnectionStatus }) {
  if (connection === 'online') return <Badge label="Online" tone="green" icon="wifi" />;
  if (connection === 'connecting') return <Badge label="Connecting" tone="amber" icon="sync-outline" />;
  if (connection === 'offline') return <Badge label="Offline" tone="red" icon="cloud-offline-outline" />;
  return <Badge label="Demo" tone="neutral" icon="flask-outline" />;
}

function AboutPoint({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.aboutPoint}>
      <Ionicons name={icon} size={15} color={colors.brandText} style={styles.aboutPointIcon} />
      <Text style={styles.aboutPointText}>{text}</Text>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  content: {
    paddingTop: spacing.sm,
  },
  header: {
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
  identityCard: {
    gap: spacing.md,
  },
  identityTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  identityText: {
    flex: 1,
    gap: 6,
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  infoList: {
    gap: 1,
  },
  scopeNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.navySoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  scopeNoteText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  section: {
    gap: spacing.md,
  },
  settingsCard: {
    gap: spacing.md,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  settingRowPressed: {
    opacity: 0.72,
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
  statusTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  settingSub: {
    fontSize: 11,
    lineHeight: 15,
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
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingVertical: spacing.xs,
  },
  detailsToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandText,
  },
  dndBox: {
    marginTop: spacing.sm,
    gap: spacing.sm,
    paddingTop: spacing.sm,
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
    lineHeight: 14,
    color: colors.amberText,
  },
  syncCard: {
    gap: spacing.md,
  },
  studentSyncWrap: {
    alignItems: 'flex-start',
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.xs,
  },
  advancedToggleText: {
    flex: 1,
    gap: 2,
  },
  advancedTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.ink,
  },
  advancedContent: {
    gap: spacing.md,
  },
  syncHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  syncTitleWrap: {
    flex: 1,
    gap: 2,
  },
  syncTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  syncSub: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.muted,
  },
  syncActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  checkText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  syncNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  syncNoteText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.muted,
  },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    color: colors.inkSoft,
  },
  aboutCard: {
    gap: spacing.md,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutText: {
    flex: 1,
    gap: 2,
  },
  aboutTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  aboutSub: {
    fontSize: 11,
    color: colors.muted,
  },
  aboutPoints: {
    gap: 8,
  },
  aboutPoint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  aboutPointIcon: {
    marginTop: 1,
  },
  aboutPointText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.inkSoft,
  },
  dangerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footer: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
