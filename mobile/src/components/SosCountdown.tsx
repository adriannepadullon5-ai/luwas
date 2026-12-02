import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './AppText';
import { radii, spacing, type Theme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { sosCountdownTick } from '../lib/haptics';
import { Button } from './ui';

export function SosCountdown({
  visible,
  programName,
  onCancel,
  onComplete,
}: {
  visible: boolean;
  programName?: string;
  onCancel: () => void;
  onComplete: () => void;
}) {
  if (!visible) return null;
  return (
    <CountdownModal
      programName={programName}
      onCancel={onCancel}
      onComplete={onComplete}
    />
  );
}

function CountdownModal({
  programName,
  onCancel,
  onComplete,
}: {
  programName?: string;
  onCancel: () => void;
  onComplete: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [count, setCount] = useState(5);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let remaining = 5;
    sosCountdownTick();
    const timer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        setCount(0);
        onCompleteRef.current();
        return;
      }
      setCount(remaining);
      sosCountdownTick();
    }, 1_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <ScrollView
        style={styles.backdrop}
        contentContainerStyle={styles.backdropContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.sirenRing}>
            <View style={styles.siren}>
              <Ionicons name="warning" size={34} color={colors.white} />
            </View>
          </View>

          <Text style={styles.eyebrow}>SENDING SOS IN</Text>
          <View style={styles.countWrap}>
            <Text
              style={styles.count}
              accessibilityLiveRegion="assertive"
              accessibilityLabel={`SOS sends in ${count} seconds`}
            >
              {count}
            </Text>
          </View>
          <Text style={styles.title}>Stay on this screen to cancel</Text>
          <Text style={styles.body}>
            Your live location and student profile will be shared with{' '}
            <Text style={styles.bodyStrong}>{programName ?? 'your program'} responders</Text>{' '}
            and campus security.
          </Text>

          <Button
            label="CANCEL SOS"
            variant="secondary"
            icon="close-circle-outline"
            onPress={onCancel}
            fullWidth
            style={styles.cancel}
            accessibilityLabel="Cancel the SOS alert"
          />
          <Text style={styles.footnote}>
            Tip: shake your phone three times to send a silent SOS without opening this
            screen.
          </Text>
        </View>
      </ScrollView>
    </Modal>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  backdropContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xxl,
    alignItems: 'center',
    ...shadow.raised,
  },
  sirenRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  siren: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 1.4,
    fontWeight: '800',
    color: colors.redText,
    marginBottom: 4,
  },
  countWrap: {
    minWidth: 104,
    minHeight: 104,
    borderRadius: 52,
    borderWidth: 5,
    borderColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.sm,
  },
  count: {
    fontSize: 52,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -2,
    lineHeight: 60,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  bodyStrong: {
    color: colors.ink,
    fontWeight: '700',
  },
  cancel: {
    borderColor: colors.lineStrong,
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
