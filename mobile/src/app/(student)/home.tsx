import { router } from 'expo-router';
import React from 'react';
import { StudentHomeScreen } from '../../screens/student/StudentHomeScreen';

export default function StudentHomeRoute() {
  return (
    <StudentHomeScreen
      onOpenAlerts={() => router.replace('/alerts')}
      onOpenProfile={() => router.replace('/profile')}
      onOpenAccessibility={() => router.push('/settings/accessibility')}
    />
  );
}
