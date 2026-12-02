import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as Network from 'expo-network';
import { Text } from '../components/AppText';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, Card, Divider, Field } from '../components/ui';
import { useApp } from '../context/AppContext';
import { formatCheckTime, ServerCheck } from '../lib/connectionMessages';
import { successFeedback, warningFeedback } from '../lib/haptics';
import { checkServerDetailed } from '../lib/serverCheck';
import { findServerForLiveLogin, type ServerDiscoveryResult } from '../lib/serverDiscovery';
import { configuredDefaultServerUrl } from '../lib/serverDefaults';
import { useResponsive } from '../lib/responsive';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';

const createDemoAccounts = ({ colors }: Theme) =>
  [
  {
    id: '2023-10482',
    name: 'Maria Santos',
    detail: 'Student · BSIT · Low vision',
    role: 'student' as const,
    initials: 'MS',
    color: colors.blueText,
  },
  {
    id: 'ADM-BSIT',
    name: 'Rico Fernandez',
    detail: 'Program admin · BSIT',
    role: 'admin' as const,
    initials: 'RF',
    color: colors.brandText,
  },
  {
    id: 'CAMPUS-0001',
    name: 'Engr. Liza Ramos',
    detail: 'Campus emergency director',
    role: 'admin' as const,
    initials: 'LR',
    color: colors.redDeep,
  },
];

export function LoginScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const demoAccounts = useMemo(() => createDemoAccounts(theme), [theme]);
  const { beginLogin, completeLogin, demoEnabled, prefs, updatePreferences } = useApp();
  const [idNumber, setIdNumber] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'id' | 'code'>('id');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverCheck, setServerCheck] = useState<ServerCheck | null>(null);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(prefs.serverUrl);
  const [checkingServer, setCheckingServer] = useState(false);
  const [askDetail, setAskDetail] = useState<string | null>(null);
  const [foundServer, setFoundServer] = useState<ServerDiscoveryResult | null>(null);
  const [discoveringServer, setDiscoveringServer] = useState(false);
  const [scanCheckedCount, setScanCheckedCount] = useState(0);
  const serverDiscoveryAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    let alive = true;
    if (!prefs.serverUrl.trim()) return;
    void checkServerDetailed(prefs.serverUrl).then((result) => {
      if (alive) setServerCheck(result);
    });
    return () => {
      alive = false;
    };
  }, [prefs.serverUrl]);

  useEffect(
    () => () => {
      serverDiscoveryAbort.current?.abort();
    },
    [],
  );

  const startServerDiscovery = useCallback(async (): Promise<ServerDiscoveryResult | null> => {
    if (discoveringServer) return null;
    setDiscoveringServer(true);
    setFoundServer(null);
    const controller = new AbortController();
    serverDiscoveryAbort.current = controller;
    try {
      const result = await findServerForLiveLogin({
        savedServerUrl: prefs.serverUrl,
        configuredServerUrl: configuredDefaultServerUrl(),
        demoEnabled: demoEnabled,
        signal: controller.signal,
        getIpAddress: () => Network.getIpAddressAsync(),
        onScanStatus: (status, checkedCount) => {
          if (status === 'searching') setScanCheckedCount(checkedCount);
        },
      });
      if (controller.signal.aborted) return null;
      if (result.status === 'found' && result.url) {
        setFoundServer(result);
        return result;
      }
      return null;
    } catch {
      return null;
    } finally {
      if (serverDiscoveryAbort.current === controller) serverDiscoveryAbort.current = null;
      setDiscoveringServer(false);
    }
  }, [discoveringServer, prefs.serverUrl, demoEnabled]);

  const cancelServerDiscovery = () => {
    serverDiscoveryAbort.current?.abort();
  };

  const startServerDiscoveryRef = useRef(startServerDiscovery);

  useEffect(() => {
    startServerDiscoveryRef.current = startServerDiscovery;
  }, [startServerDiscovery]);

  useEffect(() => {
    let alive = true;
    void startServerDiscoveryRef.current().then((result) => {
      if (!alive) return;
      if (result?.status === 'found') setFoundServer(result);
    });
    return () => {
      alive = false;
      serverDiscoveryAbort.current?.abort();
    };
  }, [prefs.serverUrl]);

  const confirmFoundServer = async () => {
    const url = foundServer?.url;
    if (!url) return;
    setFoundServer(null);
    updatePreferences({ serverUrl: url });
    await submitId(idNumber.trim(), false, url);
  };

  const saveServerUrl = () => {
    const value = serverUrlInput.trim();
    if (value !== prefs.serverUrl) updatePreferences({ serverUrl: value });
    return value || prefs.serverUrl;
  };

  const testConnection = async () => {
    const value = saveServerUrl();
    if (!value.trim()) {
      setServerCheck({
        reachable: false,
        detail: 'Enter the server address first.',
        checkedAt: Date.now(),
      });
      return;
    }
    setCheckingServer(true);
    setServerCheck(await checkServerDetailed(value));
    setCheckingServer(false);
  };

  const submitId = async (value: string, forceDemo = false, serverUrlOverride?: string) => {
    if (busy || !value.trim()) return;
    setBusy(true);
    setError(null);

    let discovery: ServerDiscoveryResult | null = null;
    if (!forceDemo && !serverUrlOverride) {
      discovery = await startServerDiscovery();
      if (discovery?.status === 'found' && discovery.url) {
        setBusy(false);
        return;
      }
    }

    const result = await beginLogin(value, forceDemo, serverUrlOverride ?? discovery?.url ?? undefined);
    setBusy(false);
    if (!result.ok) {
      if (result.mode === 'ask') {
        setAskDetail(result.detail ?? result.error ?? 'The sync server is not reachable.');
        return;
      }
      setError(result.error ?? 'Unable to log in.');
      warningFeedback();
      return;
    }
    if (result.mode === 'code') {
      setIdNumber(value);
      setCode('');
      setStep('code');
      return;
    }
    successFeedback(); // demo sign-in: the session is already set
  };

  const submitCode = async (serverUrlOverride?: string) => {
    if (busy || code.trim().length !== 6) return;
    setBusy(true);
    setError(null);
    const result = await completeLogin(idNumber, code, serverUrlOverride);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'That code did not work.');
      warningFeedback();
      return;
    }
    successFeedback();
  };

  const backToId = () => {
    setStep('id');
    setCode('');
    setError(null);
  };

  const effectiveCheck = prefs.serverUrl.trim() ? serverCheck : null;
  const live = effectiveCheck?.reachable === true;
  const checking = effectiveCheck === null && Boolean(prefs.serverUrl.trim());

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.content, responsive.content(1040)]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.decorativeCircle} />

          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Ionicons name="shield-checkmark" size={22} color={colors.white} />
            </View>
            <View>
              <Text style={styles.brand}>Luwas</Text>
              <Text style={styles.brandSub}>CAMPUS SOS</Text>
            </View>
          </View>

          <View style={[styles.columns, responsive.isWide && styles.columnsWide]}>
          <View style={styles.column}>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>Help is one{'\n'}tap away.</Text>
            <Text style={styles.heroBody}>
              A simple emergency app for PWD students. Tap for help, or shake your
              phone for a silent SOS.
            </Text>
          </View>

          <View style={styles.featureRow}>
            <Feature icon="hand-left-outline" label="1-tap SOS" />
            <Feature icon="phone-portrait-outline" label="Shake to send" />
            <Feature icon="location-outline" label="Live location" />
          </View>

          </View>
          <View style={styles.column}>
          <View style={[styles.modeCard, live ? styles.modeLive : styles.modeDemo]}>
            <Ionicons
              name={live ? 'checkmark-circle-outline' : 'information-circle-outline'}
              size={16}
              color={live ? colors.greenText : colors.amberText}
            />
            <View style={styles.modeText}>
              <Text style={styles.modeTitle}>
                {checking
                  ? 'Checking server…'
                  : live
                    ? 'Live mode · server connected'
                    : 'Demo mode · local sample data'}
              </Text>
              <Text style={styles.modeBody}>
                {checking
                  ? `Checking ${prefs.serverUrl} to see which sign-in mode is available.`
                  : live
                    ? 'Sign in with the one-time code printed in the server console.'
                    : 'To switch to Live mode, start the sync server on your Wi-Fi and set its address under Server settings.'}
              </Text>
            </View>
          </View>

          <Card style={styles.serverCard}>
            <Pressable
              onPress={() => setServerSettingsOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: serverSettingsOpen }}
              accessibilityLabel={
                serverSettingsOpen ? 'Hide server settings' : 'Show server settings'
              }
              hitSlop={8}
              style={({ pressed }) => [styles.serverToggle, pressed && styles.serverTogglePressed]}
            >
              <View style={styles.serverToggleText}>
                <Text style={styles.serverTitle}>Server settings</Text>
                <Text style={styles.serverValue} numberOfLines={1}>
                  {prefs.serverUrl || 'No server address saved'}
                </Text>
              </View>
              <Ionicons
                name={serverSettingsOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.muted}
              />
            </Pressable>

            {serverSettingsOpen ? (
              <View style={styles.serverBody}>
                <Divider />
                <Field
                  label="Saved server address"
                  value={serverUrlInput}
                  onChangeText={setServerUrlInput}
                  onBlur={saveServerUrl}
                  placeholder="http://192.168.1.10:8787"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  helper="Saved on this phone. A build-time default is used only when nothing is saved."
                  accessibilityLabel="Saved server address"
                />
                <Button
                  label="Test connection"
                  icon="wifi"
                  variant="soft"
                  compact
                  onPress={() => void testConnection()}
                  loading={checkingServer}
                  fullWidth
                />
                {serverCheck ? (
                  <View style={styles.serverCheckRow}>
                    <Ionicons
                      name={serverCheck.reachable ? 'checkmark-circle' : 'alert-circle-outline'}
                      size={15}
                      color={serverCheck.reachable ? colors.greenText : colors.redText}
                    />
                    <Text
                      style={[
                        styles.serverCheckText,
                        { color: serverCheck.reachable ? colors.greenText : colors.redText },
                      ]}
                    >
                      {serverCheck.reachable ? 'Reachable' : 'Not reachable'} ·{' '}
                      {serverCheck.detail} · {formatCheckTime(serverCheck.checkedAt)}
                    </Text>
                  </View>
                ) : null}
                {serverCheck && !serverCheck.reachable ? (
                  <View style={styles.serverCheckRow}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={15}
                      color={colors.redText}
                    />
                    <Text style={[styles.serverCheckText, { color: colors.redText }]}>
                      The saved server did not answer. Search again?
                    </Text>
                  </View>
                ) : null}
                <Button
                  label="Search again"
                  icon="refresh-outline"
                  variant="soft"
                  compact
                  fullWidth
                  onPress={() => void startServerDiscovery()}
                />
                <Button
                  label="Continue in Demo mode"
                  icon="flask-outline"
                  variant="soft"
                  compact
                  fullWidth
                  disabled={!idNumber.trim() || busy}
                  onPress={() => void submitId(idNumber.trim(), true)}
                />
                <Text style={styles.serverNote}>
                  Enter a school ID above first, or choose a demo account below.
                </Text>
              </View>
            ) : null}
          </Card>

          {discoveringServer ? (
            <Card style={styles.serverCard}>
              <View>
                <Text style={styles.modeTitle}>Looking for the Luwas server…</Text>
                <Text style={styles.modeBody}>Scanning your local network. Checked {scanCheckedCount} addresses.</Text>
              </View>
              <Button
                label="Cancel"
                icon="close-circle-outline"
                variant="soft"
                compact
                onPress={cancelServerDiscovery}
              />
            </Card>
          ) : null}

          {foundServer?.status === 'found' && foundServer.url ? (
            <Card style={styles.serverCard}>
              <View>
                <Text style={styles.modeTitle}>
                  Found Luwas server at {foundServer.url?.replace(/^https?:\/\//, '').split(':')[0]}
                </Text>
                <Text style={styles.modeBody}>Use this server for the one-time code sign-in?</Text>
              </View>
              <Button label="Use it" icon="arrow-forward" onPress={() => void confirmFoundServer()} />
              <Button
                label="Not now"
                icon="close-circle-outline"
                variant="soft"
                compact
                onPress={() => setFoundServer(null)}
              />
            </Card>
          ) : null}

          <Card style={styles.loginCard}>
            {step === 'id' ? (
              <>
                <Field
                  label="School ID number"
                  value={idNumber}
                  onChangeText={(value) => {
                    setIdNumber(value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. 2023-10482"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  autoFocus
                  returnKeyType="go"
                  onSubmitEditing={() => void submitId(idNumber)}
                  error={error}
                  helper="Use the ID number issued by the university registrar."
                  accessibilityLabel="School ID number"
                />
                <Button
                  label="Continue"
                  icon="arrow-forward"
                  onPress={() => void submitId(idNumber)}
                  loading={busy}
                  fullWidth
                  disabled={!idNumber.trim()}
                  style={styles.loginButton}
                />
                <View style={styles.secureRow}>
                  <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
                  <Text style={styles.secureText}>
                    Checked against the university directory. You will confirm with a one-time code.
                  </Text>
                </View>
              </>
            ) : (
              <>
                <Field
                  label="Login code"
                  value={code}
                  onChangeText={(value) => {
                    setCode(value.replace(/\D/g, '').slice(0, 6));
                    if (error) setError(null);
                  }}
                  placeholder="6-digit code"
                  keyboardType="number-pad"
                  maxLength={6}
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  autoCorrect={false}
                  autoFocus
                  returnKeyType="go"
                  onSubmitEditing={() => void submitCode()}
                  error={error}
                  helper={`If ${idNumber.trim()} is registered, a code was sent to the phone number on file. It expires in 5 minutes.`}
                  accessibilityLabel="Six digit login code"
                />
                <Button
                  label="Sign in"
                  icon="log-in-outline"
                  onPress={() => void submitCode()}
                  loading={busy}
                  fullWidth
                  disabled={code.trim().length !== 6}
                  style={styles.loginButton}
                />
                <Button
                  label="Use a different ID"
                  variant="soft"
                  onPress={backToId}
                  fullWidth
                  style={styles.loginButton}
                />
              </>
            )}
          </Card>

          {demoEnabled && step === 'id' ? (
          <View style={styles.demoSection}>
            <Text style={styles.demoTitle}>TRY A DEMO ACCOUNT</Text>
            <View style={styles.demoList}>
              {demoAccounts.map((account) => (
                <Pressable
                  key={account.id}
                  onPress={() => {
                    setIdNumber(account.id);
                    void submitId(account.id, true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Log in as ${account.name}, ${account.detail}`}
                  style={({ pressed }) => [styles.demoRow, pressed && styles.demoRowPressed]}
                >
                  <Avatar
                    initials={account.initials}
                    size={38}
                    background={account.color}
                  />
                  <View style={styles.demoText}>
                    <Text style={styles.demoName}>{account.name}</Text>
                    <Text style={styles.demoDetail}>{account.detail}</Text>
                  </View>
                  <View style={styles.demoIdPill}>
                    <Text style={styles.demoId}>{account.id}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          </View>
          ) : null}

          </View>
          </View>

          <View style={styles.footer}>
            <Ionicons name="heart-outline" size={14} color={colors.muted} />
            <Text style={styles.footerText}>
              Built for PWD students · Prototype for capstone defense
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={askDetail !== null}
        title="Server not reachable"
        message={askDetail ?? ''}
        confirmLabel="Continue in Demo mode"
        cancelLabel="Try again"
        tone="primary"
        onConfirm={() => {
          const id = idNumber.trim();
          setAskDetail(null);
          void submitId(id, true);
        }}
        onCancel={() => setAskDetail(null)}
      />
    </SafeAreaView>
  );
}

function Feature({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.feature}>
      <Ionicons name={icon} size={14} color={colors.brandText} />
      <Text style={styles.featureText}>{label}</Text>
    </View>
  );
}

const createStyles = ({ colors, font, shadow }: Theme) =>
  StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.huge,
    gap: spacing.xl,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  columns: {
    gap: spacing.xl,
  },
  columnsWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  column: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xl,
  },
  decorativeCircle: {
    position: 'absolute',
    top: -90,
    right: -80,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: colors.redSoft,
    opacity: 0.7,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  brand: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.8,
    lineHeight: 27,
  },
  brandSub: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 2.2,
    color: colors.redText,
    marginTop: 1,
  },
  hero: {
    gap: spacing.md,
  },
  heroTitle: {
    ...font.display,
    fontSize: 38,
    lineHeight: 42,
    color: colors.ink,
  },
  heroBody: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.inkSoft,
    maxWidth: 400,
  },
  featureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  featureText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.brandText,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  modeLive: {
    borderColor: colors.greenText,
    backgroundColor: colors.greenSoft,
  },
  modeDemo: {
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  modeText: {
    flex: 1,
    gap: 2,
  },
  modeTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.ink,
  },
  modeBody: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
  },
  serverCard: {
    gap: spacing.sm,
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 48,
  },
  serverTogglePressed: {
    opacity: 0.75,
  },
  serverToggleText: {
    flex: 1,
    gap: 2,
  },
  serverTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.ink,
  },
  serverValue: {
    fontSize: 11,
    color: colors.muted,
  },
  serverBody: {
    gap: spacing.sm,
  },
  serverCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  serverCheckText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  serverNote: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.muted,
  },
  loginCard: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  loginButton: {
    marginTop: spacing.xs,
    minHeight: 52,
  },
  secureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 2,
  },
  secureText: {
    fontSize: 11,
    color: colors.muted,
  },
  demoSection: {
    gap: spacing.sm,
  },
  demoTitle: {
    ...font.label,
    fontSize: 11,
  },
  demoList: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    minHeight: 64,
  },
  demoRowPressed: {
    backgroundColor: colors.bg,
  },
  demoText: {
    flex: 1,
    gap: 1,
  },
  demoName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.ink,
  },
  demoDetail: {
    fontSize: 11.5,
    color: colors.muted,
  },
  demoIdPill: {
    backgroundColor: colors.bg,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  demoId: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.inkSoft,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.xs,
  },
  footerText: {
    fontSize: 11,
    color: colors.muted,
  },
});
