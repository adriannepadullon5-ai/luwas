import { Redirect } from 'expo-router';
import React from 'react';
import { RoleShell } from '../../components/RoleShell';
import { useApp } from '../../context/AppContext';

export default function AdminLayout() {
  const { ready, user } = useApp();

  if (!ready) return null;
  if (!user) return <Redirect href="/login" />;
  if (user.role !== 'admin') return <Redirect href="/home" />;

  return <RoleShell role="admin" />;
}
