import { Redirect } from 'expo-router';
import React from 'react';
import { useApp } from '../context/AppContext';

export default function IndexRoute() {
  const { user } = useApp();

  if (!user) return <Redirect href="/login" />;
  return <Redirect href={user.role === 'student' ? '/home' : '/dashboard'} />;
}
