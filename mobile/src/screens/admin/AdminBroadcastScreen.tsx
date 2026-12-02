import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../../components/AppText';
import { BroadcastBanner } from '../../components/BroadcastBanner';
import { BroadcastDetailSheet } from '../../components/BroadcastDetailSheet';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Badge, Button, Card, EmptyState, Field, SectionHeader, SegmentedControl, ui } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { findProgram } from '../../data/programs';
import { warningFeedback } from '../../lib/haptics';
import { useResponsive } from '../../lib/responsive';
import { radii, spacing, type Theme } from '../../theme';
import { useTheme } from '../../context/ThemeContext';
import { Broadcast, BroadcastSeverity } from '../../types';

export function AdminBroadcastScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const responsive = useResponsive();
  const { user, broadcasts, sendBroadcast, endBroadcast, notify } = useApp();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<BroadcastSeverity>('info');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [confirmEmergency, setConfirmEmergency] = useState(false);
  const [broadcastId, setBroadcastId] = useState<string | null>(null);

  const isCampus = user?.adminLevel === 'campus';
  const program = findProgram(user?.adminProgram);
  const scope = isCampus ? 'campus' : 'program';
  const audience = isCampus ? 'every Luwas user on campus' : `${program?.name ?? 'your program'} students`;

  const scopedBroadcasts = useMemo(() => {
    const filtered = isCampus
      ? broadcasts
      : broadcasts.filter(
          (broadcast) =>
            broadcast.scope === 'campus' || broadcast.programCode === user?.adminProgram,
        );
    return [...filtered].sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [broadcasts, isCampus, user?.adminProgram]);

  const selectedBroadcast = broadcasts.find((broadcast) => broadcast.id === broadcastId) ?? null;

  const canManage = (broadcast: Broadcast): boolean => {
    if (broadcast.scope === 'campus') return isCampus;
    return isCampus || broadcast.programCode === user?.adminProgram;
  };

  const doSend = () => {
    const created = sendBroadcast({
      title,
      message,
      severity,
      scope: scope === 'campus' ? 'campus' : 'program',
    });
    if (!created) {
      notify('Only program or campus admins can send announcements.', 'danger');
      return;
    }
    setTitle('');
    setMessage('');
    setSeverity('info');
    setTitleError(null);
    setMessageError(null);
    setConfirmEmergency(false);
  };

  const submit = () => {
    const nextTitleError = title.trim() ? null : 'Add a short title so students know what happened.';
    const nextMessageError = message.trim()
      ? null
      : 'Write the instructions students should follow.';
    setTitleError(nextTitleError);
    setMessageError(nextMessageError);
    if (nextTitleError || nextMessageError) {
      warningFeedback();
      return;
    }
    if (severity === 'emergency') {
      setConfirmEmergency(true);
      return;
    }
    doSend();
  };

  const preview: Broadcast = {
    id: 'preview',
    title: title.trim() || 'Announcement title',
    message:
      message.trim() ||
      'Your message will appear here exactly as students will see it in the app.',
    severity,
    scope: scope === 'campus' ? 'campus' : 'program',
    programCode: scope === 'program' ? user?.adminProgram : undefined,
    programName: scope === 'program' ? program?.name : undefined,
    createdAt: new Date().toISOString(),
    createdBy: user?.name ?? 'You',
    active: true,
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={[ui.screenContent, styles.content, responsive.content()]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>ANNOUNCEMENTS</Text>
          <Text style={styles.title}>Send an alert</Text>
          <Text style={styles.subtitle}>
            {isCampus
              ? 'Reach every student and staff device on campus.'
              : `Reach ${program?.name ?? 'your program'} students only.`}
          </Text>
        </View>

        <View style={[styles.columns, responsive.isWide && styles.columnsWide]}>
        <View style={[styles.column, responsive.isWide && styles.columnPrimary]}>
        <Card style={styles.composer}>
          <View style={styles.composerHeader}>
            <View style={styles.composerIcon}>
              <Ionicons name="megaphone" size={20} color={colors.brandText} />
            </View>
            <View style={styles.composerTitleWrap}>
              <Text style={styles.composerTitle}>New announcement</Text>
              <Text style={styles.composerSub}>Sent instantly to {audience}</Text>
            </View>
            <Badge
              label={scope === 'campus' ? 'Campus-wide' : program?.short ?? 'Program'}
              tone={scope === 'campus' ? 'red' : 'blue'}
            />
          </View>

          <Field
            label="Title"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              if (titleError) setTitleError(null);
            }}
            placeholder="e.g. Campus fire drill at 9:00 AM"
            maxLength={80}
            error={titleError}
            returnKeyType="next"
            accessibilityHint="Short summary shown in bold on the alert"
          />
          <Field
            label="Message"
            value={message}
            onChangeText={(value) => {
              setMessage(value);
              if (messageError) setMessageError(null);
            }}
            placeholder="Give clear, short instructions. Tell students what to do and where to go."
            multiline
            maxLength={320}
            style={styles.messageInput}
            helper={`${message.length}/320 characters`}
            error={messageError}
            accessibilityHint="Instructions students should follow"
          />

          <View style={styles.severityWrap}>
            <Text style={styles.fieldLabel}>Alert level</Text>
            <SegmentedControl<BroadcastSeverity>
              value={severity}
              onChange={setSeverity}
              options={[
                { value: 'info', label: 'Info', icon: 'information-circle-outline' },
                { value: 'warning', label: 'Advisory', icon: 'alert-circle-outline' },
                { value: 'emergency', label: 'Emergency', icon: 'warning-outline' },
              ]}
            />
          </View>

          {severity === 'emergency' ? (
            <View style={styles.emergencyNote}>
              <Ionicons name="warning" size={18} color={colors.redText} />
              <Text style={styles.emergencyNoteText}>
                Emergency alerts open a full-screen warning and vibrate {audience}{' '}
                until acknowledged. Use only for a real campus emergency.
              </Text>
            </View>
          ) : null}

          <View style={styles.previewWrap}>
            <Text style={styles.fieldLabel}>Preview</Text>
            <BroadcastBanner broadcast={preview} />
          </View>

          <Button
            label={severity === 'emergency' ? 'Send emergency alert' : 'Send announcement'}
            icon={severity === 'emergency' ? 'warning' : 'paper-plane'}
            variant={severity === 'emergency' ? 'danger' : 'primary'}
            onPress={submit}
            fullWidth
          />
        </Card>

        <View style={styles.helpCard}>
          <Ionicons name="information-circle-outline" size={18} color={colors.brandText} />
          <Text style={styles.helpText}>
            {isCampus
              ? 'Campus-wide alerts reach all programs. Program coordinators can only message their own students.'
              : 'Program alerts reach your students only. Campus-wide emergencies are handled by the Campus Emergency Office.'}
          </Text>
        </View>

        </View>
        <View style={[styles.column, responsive.isWide && styles.columnSecondary]}>
        <View style={styles.section}>
          <SectionHeader title="Announcement history" />
          {scopedBroadcasts.length === 0 ? (
            <Card>
              <EmptyState
                icon="megaphone-outline"
                title="No announcements yet"
                message="Announcements you send will be listed here with their status."
              />
            </Card>
          ) : (
            <View style={styles.list}>
              {scopedBroadcasts.map((broadcast) => (
                <View key={broadcast.id} style={styles.historyItem}>
                  <BroadcastBanner
                    broadcast={broadcast}
                    showInactive
                    onPress={() => setBroadcastId(broadcast.id)}
                  />
                  <View style={styles.historyMeta}>
                    <Text style={styles.historyMetaText}>
                      {broadcast.active ? 'Active' : 'Ended'} ·{' '}
                      {broadcast.scope === 'campus'
                        ? 'Campus-wide'
                        : broadcast.programCode ?? 'Program'}
                    </Text>
                    {broadcast.active && canManage(broadcast) ? (
                      <Button
                        label="End"
                        variant="ghost"
                        compact
                        icon="stop-circle-outline"
                        onPress={() => endBroadcast(broadcast.id)}
                      />
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
        </View>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmEmergency}
        title={
          isCampus
            ? 'Send a campus-wide emergency?'
            : `Send a ${program?.short ?? 'program'} emergency?`
        }
        message={`This opens a full-screen emergency alert and vibrates ${audience} until each person acknowledges it. Only continue for a real emergency.`}
        confirmLabel="Send emergency"
        cancelLabel="Not now"
        onConfirm={doSend}
        onCancel={() => setConfirmEmergency(false)}
      />

      <BroadcastDetailSheet
        broadcast={selectedBroadcast}
        onClose={() => setBroadcastId(null)}
        onEnd={
          selectedBroadcast && canManage(selectedBroadcast)
            ? () => {
                endBroadcast(selectedBroadcast.id);
                setBroadcastId(null);
              }
            : undefined
        }
      />
    </>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
  content: {
    paddingTop: spacing.sm,
  },
  columns: {
    gap: spacing.lg,
  },
  columnsWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xl,
  },
  column: {
    flex: 1,
    minWidth: 0,
    gap: spacing.lg,
  },
  columnPrimary: {
    flex: 1.1,
  },
  columnSecondary: {
    flex: 0.9,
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
  subtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 2,
  },
  composer: {
    gap: spacing.lg,
  },
  composerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  composerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerTitleWrap: {
    flex: 1,
    gap: 2,
  },
  composerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  composerSub: {
    fontSize: 10.5,
    color: colors.muted,
  },
  messageInput: {
    minHeight: 104,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  severityWrap: {
    gap: 7,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  emergencyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.redSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.redLine,
  },
  emergencyNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.redDeep,
  },
  previewWrap: {
    gap: 7,
  },
  helpCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.navySoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  helpText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.inkSoft,
  },
  section: {
    gap: spacing.md,
  },
  list: {
    gap: spacing.md,
  },
  historyItem: {
    gap: 4,
  },
  historyMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  historyMetaText: {
    fontSize: 10.5,
    color: colors.muted,
    fontWeight: '600',
  },
});
