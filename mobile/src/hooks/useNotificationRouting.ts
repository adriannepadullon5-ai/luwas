import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useApp } from '../context/AppContext';

/** Opens the screen that matches the tapped notification, including cold starts. */
export function useNotificationRouting(): void {
  const { ready, user } = useApp();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (Platform.OS === 'web' || !ready || !user) return;
    let cancelled = false;

    const open = (response: Notifications.NotificationResponse) => {
      if (cancelled) return;
      const id = response.notification.request.identifier;
      if (handled.current.has(id)) return;
      const data = response.notification.request.content.data as Record<string, unknown>;
      const alertId = typeof data.alertId === 'string' ? data.alertId : null;

      if (user.role === 'admin') {
        if (data.type === 'sos' && alertId && /^[a-zA-Z0-9_-]+$/.test(alertId)) {
          router.replace({ pathname: '/dashboard', params: { alertId } });
        } else if (data.type === 'broadcast') {
          router.replace('/dashboard');
        }
      } else if (data.type === 'broadcast' || data.type === 'sos') {
        // Students review emergency broadcasts and their alerts from My alerts.
        router.replace('/alerts');
      }
      handled.current.add(id);
    };

    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) open(response);
      })
      .catch(() => {
        // No pending tap, or notifications are unavailable.
      });

    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [ready, user]);
}
