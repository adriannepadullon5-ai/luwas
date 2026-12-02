import { Radio, Megaphone, Settings, Sun, Moon, LogOut, Menu, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { applyTheme, getStoredTheme, type ThemeMode } from '../lib/theme';
import type { ConnectionStatus, DirectoryPerson } from '../types';

export type NavTab = 'live' | 'broadcasts' | 'settings';

interface Props {
  user: DirectoryPerson;
  connection: ConnectionStatus;
  lastUpdatedAt: number | null;
  monitoring: boolean;
  muted: boolean;
  onStartMonitoring: () => void;
  onStopMonitoring: () => void;
  onToggleMute: () => void;
  onSignOut: () => void;
  tab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: ReactNode;
}

function scopeLabel(user: DirectoryPerson): string {
  if (user.adminLevel === 'campus') return 'Campus-wide';
  return `${user.adminProgram ?? 'Program'} · Program admin`;
}

function formatTime(ts: number | null): string {
  if (!ts) return 'never';
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function ConnectionPill({ status, lastUpdatedAt }: { status: ConnectionStatus; lastUpdatedAt: number | null }) {
  const label = status === 'online' ? 'Live' : status === 'reconnecting' ? 'Reconnecting…' : 'Offline: check the server';
  const cls = status === 'online' ? 'conn-pill conn-live' : status === 'reconnecting' ? 'conn-pill conn-reconnecting' : 'conn-pill conn-offline';
  const title = `Last update: ${formatTime(lastUpdatedAt)}`;
  return (
    <span className={cls} role="status" aria-live="polite" title={title}>
      <span className="dot" aria-hidden="true" />
      {label}
    </span>
  );
}

export function AppShell(props: Props) {
  const { user, connection, lastUpdatedAt, monitoring, muted, onStartMonitoring, onStopMonitoring, onToggleMute, onSignOut, tab, onTabChange, children } = props;
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => { applyTheme(theme); }, [theme]);

  const navItems: { id: NavTab; label: string; Icon: typeof Radio }[] = [
    { id: 'live', label: 'Live response', Icon: Radio },
    { id: 'broadcasts', label: 'Broadcasts', Icon: Megaphone },
    ...(user.adminLevel === 'campus' ? [{ id: 'settings' as NavTab, label: 'Settings', Icon: Settings }] : []),
  ];

  return (
    <div className="app-shell">
      <a href="#main-content" className="visually-hidden-focusable btn btn-primary" style={{ position: 'absolute', left: 8, top: 8, zIndex: 200 }}>Skip to content</a>
      <header className="topbar">
        <div className="topbar-left">
          <p className="brand">Luwas</p>
          <span className="scope-badge"><ShieldCheck size={14} aria-hidden="true" />{scopeLabel(user)}</span>
          <ConnectionPill status={connection} lastUpdatedAt={lastUpdatedAt} />
        </div>
        <div className="topbar-right">
          {monitoring ? (
            <>
              <span className="badge badge-info" aria-label="Monitoring is on"><Volume2 size={14} aria-hidden="true" />Monitoring on</span>
              <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={onToggleMute} aria-label={muted ? 'Unmute alerts' : 'Mute alerts'} title={muted ? 'Unmute' : 'Mute'}>
                {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onStopMonitoring}>Stop monitoring</button>
            </>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={onStartMonitoring}>Start monitoring</button>
          )}
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setTheme((t) => t === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <div style={{ position: 'relative' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen}>
              <Menu size={16} aria-hidden="true" /> <span className="nav-label-inline">{user.name}</span>
            </button>
            {menuOpen ? (
              <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 4, minWidth: 180, zIndex: 50, boxShadow: 'var(--shadow)' }} onMouseLeave={() => setMenuOpen(false)}>
                <div style={{ padding: '8px 10px', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{user.name}</div>
                <button type="button" role="menuitem" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => { setMenuOpen(false); onSignOut(); }}>
                  <LogOut size={16} aria-hidden="true" /> Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {connection === 'offline' ? (
        <div className="offline-banner" role="status">
          <span>Offline: check the server.</span>
          <span style={{ fontWeight: 400 }}>Last update: {formatTime(lastUpdatedAt)}</span>
        </div>
      ) : null}

      <div className="app-body">
        <nav className="nav-rail" aria-label="Main navigation">
          {navItems.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="nav-item" aria-current={tab === id ? 'page' : undefined} onClick={() => onTabChange(id)}>
              <Icon size={20} aria-hidden="true" />
              <span className="nav-label">{label}</span>
            </button>
          ))}
        </nav>
        <div className="app-main" id="main-content" tabIndex={-1}>
          {children}
        </div>
      </div>
    </div>
  );
}
