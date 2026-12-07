import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
} from 'react-native';
import '../tasks/backgroundSilentSos';
import { Text } from '../components/AppText';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Toast } from '../components/Toast';
import { AppProvider, useApp } from '../context/AppContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { useNotificationRouting } from '../hooks/useNotificationRouting';
import { useResponsive } from '../lib/responsive';
import { spacing, type Theme } from '../theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemeProvider>
          <RootFrame />
        </ThemeProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

function RootFrame() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { ready, toast } = useApp();
  const { isWide, shellWidth } = useResponsive();
  useNotificationRouting();

  return (
    <View style={[styles.root, isWide && styles.rootWide]}>
      <View
        style={[
          styles.shell,
          isWide && styles.shellWide,
          isWide && { maxWidth: shellWidth },
        ]}
      >
        {!ready ? (
          <Splash />
        ) : (
          <>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
              }}
            />
            {toast ? <Toast key={toast.id} toast={toast} /> : null}
          </>
        )}
      </View>
    </View>
  );
}

function Splash() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.splash}>
      <View style={styles.splashLogo}>
        <Ionicons name="shield-checkmark" size={34} color={colors.white} />
      </View>
      <Text style={styles.splashTitle}>Luwas</Text>
      <Text style={styles.splashSub}>CAMPUS SOS</Text>
      <ActivityIndicator color={colors.redText} style={{ marginTop: spacing.xl }} />
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
  },
  rootWide: {
    backgroundColor: colors.shell,
  },
  shell: {
    flex: 1,
    width: '100%',
    backgroundColor: colors.bg,
  },
  shellWide: {
    marginVertical: 16,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.lineStrong,
    ...shadow.raised,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    gap: 2,
  },
  splashLogo: {
    width: 74,
    height: 74,
    borderRadius: 22,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    ...shadow.raised,
  },
  splashTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -1,
  },
  splashSub: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 3,
    color: colors.redText,
  },
});
