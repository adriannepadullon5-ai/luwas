import { useCallback, useEffect, useRef, useState } from 'react';
import type { SosAlert } from '../types';

interface Monitoring {
  monitoring: boolean;
  muted: boolean;
  canNotify: boolean;
  notifyNote: string | null;
  startMonitoring: () => Promise<void>;
  stopMonitoring: () => void;
  toggleMute: () => void;
  announcement: string;
}

function isSecureNotificationContext(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && 'Notification' in window;
}

export function useMonitoring(alerts: SosAlert[]): Monitoring {
  const [monitoring, setMonitoring] = useState(false);
  const [muted, setMuted] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const seenRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const alarmingRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);

  const activeAlerts = alerts.filter((a) => a.status === 'active');
  const activeCount = activeAlerts.length;
  const canNotify = isSecureNotificationContext();
  const notifyNote = canNotify ? null : 'Desktop notifications are unavailable on plain http. Use https or localhost for notifications.';

  // Tab title
  useEffect(() => {
    const base = 'Luwas Admin';
    document.title = activeCount > 0 ? `(${activeCount}) ${base}` : base;
  }, [activeCount]);

  const stopSound = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const beep = useCallback(() => {
    const ctx = audioRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(660, now + 0.15);
    osc.frequency.setValueAtTime(880, now + 0.3);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.2, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }, []);

  const startSound = useCallback(() => {
    if (intervalRef.current !== null) return;
    beep();
    intervalRef.current = window.setInterval(beep, 1200);
  }, [beep]);

  // Track alarming alerts
  useEffect(() => {
    const activeIds = new Set(activeAlerts.map((a) => a.id));
    // remove acknowledged/resolved
    for (const id of Array.from(alarmingRef.current)) {
      if (!activeIds.has(id)) alarmingRef.current.delete(id);
    }
    if (!monitoring) {
      // initialize seen set so we don't alarm on first load
      if (!initializedRef.current) {
        alerts.forEach((a) => seenRef.current.add(a.id));
        initializedRef.current = true;
      }
      return;
    }
    if (!initializedRef.current) {
      alerts.forEach((a) => seenRef.current.add(a.id));
      initializedRef.current = true;
      return;
    }
    for (const alert of activeAlerts) {
      if (!seenRef.current.has(alert.id)) {
        seenRef.current.add(alert.id);
        alarmingRef.current.add(alert.id);
        setAnnouncement(`New SOS alert from ${alert.studentName}.`);
        if (canNotify && Notification.permission === 'granted') {
          try {
            new Notification('New SOS alert', {
              body: `${alert.studentName} needs help.`,
              tag: alert.id,
            });
          } catch {
            // ignore notification errors
          }
        }
      } else {
        seenRef.current.add(alert.id);
      }
    }
    // also mark all seen
    alerts.forEach((a) => seenRef.current.add(a.id));
  }, [alerts, activeAlerts, monitoring, canNotify]);

  // Sound control
  useEffect(() => {
    const shouldPlay = monitoring && !muted && alarmingRef.current.size > 0;
    if (shouldPlay) startSound();
    else stopSound();
  }, [monitoring, muted, alerts, startSound, stopSound]); // alerts dep so we re-evaluate

  useEffect(() => () => {
    stopSound();
    audioRef.current?.close().catch(() => {});
  }, [stopSound]);

  const startMonitoring = useCallback(async () => {
    if (!audioRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioRef.current = new Ctx();
    }
    if (audioRef.current.state === 'suspended') await audioRef.current.resume();
    if (canNotify && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch { /* ignore */ }
    }
    // mark current alerts seen so we don't blast on start, but keep existing active as not alarming
    alerts.forEach((a) => seenRef.current.add(a.id));
    initializedRef.current = true;
    setMonitoring(true);
  }, [alerts, canNotify]);

  const stopMonitoring = useCallback(() => {
    setMonitoring(false);
    stopSound();
  }, [stopSound]);

  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  return { monitoring, muted, canNotify, notifyNote, startMonitoring, stopMonitoring, toggleMute, announcement };
}
