import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { Badge } from './ui';
import { emergencyTypeMeta } from '../lib/emergencyType';
import { EmergencyType } from '../types';

/** Read-only text + icon for an emergency type. Old alerts without a type render nothing. */
export function EmergencyTypeBadge({
  type,
  style,
}: {
  type?: EmergencyType;
  style?: StyleProp<ViewStyle>;
}) {
  const meta = emergencyTypeMeta(type);
  if (!meta) return null;
  return <Badge label={meta.label} tone={meta.tone} icon={meta.icon} style={style} />;
}
