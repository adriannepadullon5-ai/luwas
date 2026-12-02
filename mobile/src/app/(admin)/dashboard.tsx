import { router } from 'expo-router';
import React from 'react';
import { AdminDashboardScreen } from '../../screens/admin/AdminDashboardScreen';

export default function AdminDashboardRoute() {
  return (
    <AdminDashboardScreen
      onOpenBroadcast={() => router.replace('/broadcast')}
      onOpenMap={(filter) =>
        router.replace({ pathname: '/map', params: filter ? { filter } : undefined })
      }
      onOpenProfile={() => router.replace('/admin-profile')}
    />
  );
}
