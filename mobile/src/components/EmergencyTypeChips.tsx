import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import {
  EMERGENCY_TYPES,
  EMERGENCY_TYPE_META,
} from '../lib/emergencyType';
import { emergencyTypeSummary } from '../lib/sosPresentation';
import { radii, spacing, type Theme } from '../theme';
import { EmergencyType } from '../types';

/**
 * Optional details a student can add after the SOS has gone out. Chips stay on one
 * horizontal line; once a type is chosen they collapse to a single "Medical · Change"
 * pill. Leaving everything unselected is valid.
 */
export function EmergencyTypeChips({
  selected,
  pending,
  onSelect,
}: {
  selected?: EmergencyType;
  pending?: boolean;
  onSelect: (type: EmergencyType) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [expanded, setExpanded] = useState(false);
  const summary = emergencyTypeSummary(selected);

  if (summary && !expanded) {
    const busy = Boolean(pending);
    return (
      <Pressable
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityLabel={`${summary}${busy ? ', saving' : ''}. Tap to change`}
        accessibilityState={{ busy, expanded: false }}
        style={({ pressed }) => [styles.chip, styles.chipSelected, pressed && styles.chipPressed]}
      >
        <Ionicons
          name={EMERGENCY_TYPE_META[selected as EmergencyType].icon}
          size={16}
          color={colors.brandText}
        />
        <Text style={styles.chipTextSelected}>{busy ? `${summary} · Saving…` : summary}</Text>
        <Ionicons name="chevron-forward" size={14} color={colors.brandText} />
      </Pressable>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessible
      accessibilityRole="radiogroup"
      accessibilityLabel="Optional emergency type"
      contentContainerStyle={styles.row}
    >
      {EMERGENCY_TYPES.map((type) => {
        const meta = EMERGENCY_TYPE_META[type];
        const isSelected = selected === type;
        return (
          <Pressable
            key={type}
            onPress={() => {
              onSelect(type);
              setExpanded(false);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected, busy: isSelected && Boolean(pending) }}
            accessibilityLabel={`${meta.label}${isSelected ? (pending ? ', selected, saving' : ', selected') : ''}`}
            hitSlop={4}
            style={({ pressed }) => [
              styles.chip,
              isSelected && styles.chipSelected,
              pressed && styles.chipPressed,
            ]}
          >
            <Ionicons
              name={meta.icon}
              size={16}
              color={isSelected ? colors.brandText : colors.inkSoft}
            />
            <Text
              style={[styles.chipText, isSelected && styles.chipTextSelected]}
              numberOfLines={1}
            >
              {meta.label}
            </Text>
            {isSelected && pending ? (
              <Text style={styles.pending}>Saving…</Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingRight: spacing.sm,
    },
    chip: {
      minHeight: 44,
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.lineStrong,
      backgroundColor: colors.surface,
    },
    chipSelected: {
      borderColor: colors.brandText,
      backgroundColor: colors.navySoft,
    },
    chipPressed: {
      opacity: 0.75,
    },
    chipText: {
      flexShrink: 1,
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '600',
      color: colors.inkSoft,
    },
    chipTextSelected: {
      color: colors.brandText,
      fontWeight: '800',
      fontSize: 13,
      lineHeight: 18,
    },
    pending: {
      fontSize: 11,
      lineHeight: 15,
      color: colors.inkSoft,
    },
  });
