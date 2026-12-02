import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { LoginScreen } from '../screens/LoginScreen';

export default function LoginRoute() {
  const { user } = useApp();
  const { isDark } = useTheme();

  if (user) return <Redirect href={user.role === 'student' ? '/home' : '/dashboard'} />;

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LoginScreen />
    </>
  );
}
