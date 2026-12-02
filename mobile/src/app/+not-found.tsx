import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import {
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/ui';
import { spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';

export default function NotFoundRoute() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <View style={styles.icon}>
          <Ionicons name="compass-outline" size={34} color={colors.brandText} />
        </View>
        <Text style={styles.title}>Page not found</Text>
        <Text style={styles.body}>
          This screen does not exist. Return to Luwas to continue.
        </Text>
        <Button
          label="Go back home"
          icon="arrow-back"
          variant="primary"
          onPress={() => router.replace('/')}
        />
      </View>
    </SafeAreaView>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.md,
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: spacing.sm,
  },
});
