import {
  AlertKind,
  AppUser,
  Broadcast,
  BroadcastScope,
  BroadcastSeverity,
  ConnectionStatus,
  EmergencyType,
  Preferences,
  SosAlert,
  ToastMessage,
} from '../types';
import type { LocationSnapshot } from '../lib/location';

export interface LoginResult {
  ok: boolean;
  error?: string;
}

export interface BeginLoginResult extends LoginResult {
  /** 'code': one-time code requested. 'demo': signed in locally. 'ask': server unreachable, user chooses. */
  mode?: 'code' | 'demo' | 'ask' | 'error';
  /** Plain-language result shown on the login screen. */
  detail?: string;
}

export interface BroadcastInput {
  title: string;
  message: string;
  severity: BroadcastSeverity;
  scope: BroadcastScope;
}

export interface AppContextValue {
  ready: boolean;
  user: AppUser | null;
  alerts: SosAlert[];
  broadcasts: Broadcast[];
  prefs: Preferences;
  connection: ConnectionStatus;
  /** SOS alerts still queued on this phone, waiting for the server to accept them. */
  pendingSosCount: number;
  toast: ToastMessage | null;
  activeEmergency: Broadcast | null;
  shakeAvailable: boolean;
  pushAvailable: boolean;
  pushEnabled: boolean;
  pushPermissionDenied: boolean;
  pushStatus: string;
  /** Technical push registration detail behind the dev/admin "Details" row. */
  pushDetail: string;
  openPushSettings: () => void;
  sendTestNotification: () => Promise<void>;
  sendEmergencyTestNotification: () => Promise<void>;
  voiceAvailable: boolean;
  voiceListening: boolean;
  voicePermissionDenied: boolean;
  openVoiceSettings: () => void;
  demoEnabled: boolean;
  beginLogin: (idNumber: string, forceDemo?: boolean, serverUrlOverride?: string) => Promise<BeginLoginResult>;
  completeLogin: (idNumber: string, code: string, serverUrlOverride?: string) => Promise<LoginResult>;
  logout: () => void;
  sendSos: (kind: AlertKind, snapshot?: LocationSnapshot) => Promise<SosAlert | null>;
  cancelAlert: (id: string) => void;
  setEmergencyType: (id: string, type: EmergencyType) => void;
  acknowledgeAlert: (id: string) => void;
  resolveAlert: (id: string) => void;
  sendBroadcast: (input: BroadcastInput) => Broadcast | null;
  endBroadcast: (id: string) => void;
  acknowledgeEmergency: (id: string) => void;
  updatePreferences: (patch: Partial<Preferences>) => void;
  connectLive: (url?: string) => Promise<{ ok: boolean; detail: string }>;
  disconnectLive: () => void;
  refreshFromServer: () => Promise<void>;
  resetDemo: () => Promise<void>;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}
