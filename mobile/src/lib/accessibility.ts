import * as Speech from 'expo-speech';
import { AccessibilityInfo } from 'react-native';
import { TextScale } from '../types';

export interface TextScaleOption {
  value: TextScale;
  label: string;
  short: string;
  factor: number;
}

export const TEXT_SCALE_OPTIONS: TextScaleOption[] = [
  { value: 'standard', label: 'Standard', short: 'Aa', factor: 1 },
  { value: 'large', label: 'Large', short: 'Aa', factor: 1.18 },
  { value: 'extra', label: 'Extra large', short: 'Aa', factor: 1.36 },
];

export function textScaleFactor(scale: TextScale | undefined): number {
  return TEXT_SCALE_OPTIONS.find((option) => option.value === scale)?.factor ?? 1;
}

/**
 * Screen readers pick this up immediately. It is safe to call on every platform;
 * unsupported environments simply ignore the announcement.
 */
export function announceToScreenReader(text: string): void {
  try {
    AccessibilityInfo.announceForAccessibility(text);
  } catch {
    // Accessibility announcements are best-effort.
  }
}

/** Read a sentence aloud with the device voice. */
export function speak(text: string): void {
  try {
    Speech.stop().catch(() => undefined);
    Speech.speak(text, {
      language: 'en-US',
      rate: 0.92,
      pitch: 1,
    });
  } catch {
    // Text-to-speech may be unavailable (for example, some web browsers).
  }
}

/** Emergency read-aloud always uses the device's maximum voice volume. */
export function speakEmergency(text: string): void {
  try {
    Speech.stop().catch(() => undefined);
    Speech.speak(text, {
      language: 'en-US',
      rate: 0.92,
      pitch: 1,
      volume: 1,
    });
  } catch {
    // Text-to-speech may be unavailable (for example, some web browsers).
  }
}

export function stopSpeaking(): void {
  Speech.stop().catch(() => undefined);
}

/**
 * Announce an event to assistive technology, and optionally read it aloud.
 * Used for SOS confirmations and campus emergencies so blind and low-vision
 * students get the same information as everyone else.
 */
export function announceEvent(text: string, voiceEnabled: boolean): void {
  announceToScreenReader(text);
  if (voiceEnabled) speak(text);
}

export const SPEECH_SAMPLE =
  'Luwas voice alerts are on. I will read SOS updates and campus emergencies aloud.';
