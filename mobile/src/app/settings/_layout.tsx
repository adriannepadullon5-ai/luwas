import { Redirect } from 'expo-router';
import React from 'react';
import { RoleShell } from '../../components/RoleShell';
import { useApp } from '../../context/AppContext';

export default function SettingsLayout() {
  const { ready, user } = useApp();

  if (!ready) return null;
  if (!user) return <Redirect href="/login" />;
  if (user.role !== 'student') return <Redirect href="/login" />;

  return <RoleShell />;
}
