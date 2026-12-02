export type Role = 'student' | 'admin';
export type AdminLevel = 'program' | 'campus';
export type AlertKind = 'sos' | 'silent';
export type EmergencyType = 'medical' | 'fire' | 'mobility' | 'unsafe' | 'other';
export type LocationSource = 'gps' | 'last-known' | 'manual' | 'unavailable';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type BroadcastSeverity = 'info' | 'warning' | 'emergency';
export type BroadcastScope = 'campus' | 'program';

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

export interface SosAlert {
  id: string;
  studentIdNumber: string;
  studentName: string;
  studentDisability?: string;
  studentContact?: string;
  caregiverName?: string;
  caregiverPhone?: string;
  programCode: string;
  kind: AlertKind;
  emergencyType?: EmergencyType;
  status: AlertStatus;
  createdAt: string;
  updatedAt: string;
  acknowledgedBy?: string;
  resolvedAt?: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  locationLabel: string;
  locationSource?: LocationSource;
}

export interface Broadcast {
  id: string;
  title: string;
  message: string;
  severity: BroadcastSeverity;
  scope: BroadcastScope;
  programCode?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  active: boolean;
  endedAt?: string;
}

export interface SyncState {
  updatedAt: string;
  alerts: SosAlert[];
  broadcasts: Broadcast[];
}

export interface VerifiedLogin {
  token: string;
  expiresAt: string;
  user: DirectoryPerson;
}

export type ConnectionStatus = 'online' | 'reconnecting' | 'offline';
