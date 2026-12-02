import { Redirect } from 'expo-router';
import React from 'react';
import { RoleShell } from '../../components/RoleShell';
import { useApp } from '../../context/AppContext';

export default function StudentLayout() {
  const { ready, user } = useApp();

  if (!ready) return null;
  if (!user) return <Redirect href="/login" />;
  if (user.role !== 'student') return <Redirect href="/dashboard" />;

  return <RoleShell role="student" />;
}
