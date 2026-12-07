export type Role = 'student' | 'admin';

export type AdminLevel = 'program' | 'campus';

export type AlertKind = 'sos' | 'silent';

/** Optional category a student can add after an SOS has already been sent. */
export type EmergencyType = 'medical' | 'fire' | 'mobility' | 'unsafe' | 'other';

export type LocationSource = 'gps' | 'last-known' | 'manual' | 'unavailable';

/** A campus building the student picked when the device could not provide a GPS fix. */
export interface SavedLocation {
  name: string;
  lat: number;
  lng: number;
}

export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export type BroadcastSeverity = 'info' | 'warning' | 'emergency';

export type BroadcastScope = 'campus' | 'program';

export interface Program {
  code: string;
  name: string;
  short: string;
  color: string;
  soft: string;
}

export interface DirectoryPerson {
  idNumber: string;
  name: string;
  role: Role;
  programCode?: string;
  adminLevel?: AdminLevel;
  adminProgram?: string;
  title?: string;
  disability?: string;
  contact?: string;
}

export interface AppUser extends DirectoryPerson {
  initials: string;
  programName: string;
}

export interface SosAlert {
  id: string;
  studentIdNumber: string;
  studentName: string;
  programCode: string;
  programName: string;
  kind: AlertKind;
  status: AlertStatus;
  /** Optional; old alerts may not have one. Chosen after the SOS is sent. */
  emergencyType?: EmergencyType;
  /** Local-only: the chosen type is on this phone but has not reached the server yet. */
  emergencyTypePending?: boolean;
  lat: number;
  lng: number;
  locationLabel: string;
  /** Where the coordinates came from. 'unavailable' means responders must not trust lat/lng. */
  locationSource?: LocationSource;
  /** Horizontal accuracy in metres when the device reported it. */
  locationAccuracy?: number;
  createdAt: string;
  updatedAt: string;
  device?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  /** Copied from the student profile so responders know how to assist. */
  studentDisability?: string;
  caregiverName?: string;
  caregiverPhone?: string;
}

export interface Broadcast {
  id: string;
  title: string;
  message: string;
  severity: BroadcastSeverity;
  scope: BroadcastScope;
  programCode?: string;
  programName?: string;
  createdAt: string;
  createdBy: string;
  active: boolean;
  endedAt?: string;
}

export interface AuthSession {
  user: AppUser;
  /** Bearer token for the sync server. Null for offline demo sessions. */
  token: string | null;
  expiresAt?: string;
}

export interface SyncState {
  alerts: SosAlert[];
  broadcasts: Broadcast[];
  updatedAt: string;
}

export interface Preferences {
  silentSosEnabled: boolean;
  liveSync: boolean;
  serverUrl: string;
  acknowledgedBroadcastIds: string[];

  /** Appearance: follow the device, or force day / night mode. */
  themeMode: ThemeMode;

  /** Accessibility: app-level text enlargement. */
  textScale: TextScale;
  /** Accessibility: darker, bolder text for low vision. */
  highContrastText: boolean;
  /** Accessibility: read key alerts aloud with text-to-speech. */
  voiceAnnouncements: boolean;
  /** Accessibility: flash the screen during campus emergencies. */
  visualAlerts: boolean;
  /** Accessibility: looping siren for unacknowledged campus emergencies. On by default. */
  sirenEnabled: boolean;
  /** Android: raise the alarm stream during an emergency, then restore it. On by default. */
  raiseAlarmVolume: boolean;
  /** Accessibility: listen for a repeated help phrase while the app is open. */
  voiceSosEnabled: boolean;
  /** Accessibility: disable pulses, slides, and other non-essential motion. */
  reduceMotion: boolean;
  /** Accessibility: silent SOS from a background shake while the screen is off. Android only. */
  backgroundShakeEnabled: boolean;
  /** Accessibility: trusted person responders can call. */
  caregiverName: string;
  caregiverPhone: string;

  /** Last campus landmark the student chose as a fallback when GPS is unavailable. */
  manualLocation: SavedLocation | null;
}

export type TextScale = 'standard' | 'large' | 'extra';

export type ThemeMode = 'system' | 'light' | 'dark';

export type ConnectionStatus = 'demo' | 'connecting' | 'online' | 'offline';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}
