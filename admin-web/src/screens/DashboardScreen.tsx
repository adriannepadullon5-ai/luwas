import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Copy, MapPin, Search, Radio, Megaphone, Info, AlertTriangle, Siren } from 'lucide-react';
import { acknowledgeAlert, createBroadcast, endBroadcast, resetDemoData, resolveAlert } from '../lib/api';
import { alertCounts, hasUsableLocation, isStaleAlert, locationSourceLabel, locationWarning, STALE_ALERT_MS, type AlertFilter } from '../lib/alerts';
import { CAMPUS, landmarkLabel } from '../lib/campus';
import { formatDateTime, mapsUrl } from '../lib/format';
import { StatusBadge, TypeBadge, EmptyState, ErrorState, SkeletonRows, Drawer, Dialog } from '../components/ui';
import type { NavTab } from '../components/AppShell';
import type { Broadcast, BroadcastSeverity, BroadcastScope, ConnectionStatus, DirectoryPerson, SosAlert } from '../types';

const PROGRAMS: Record<string, string> = { BSIT: 'BSIT', BSN: 'BSN', BSBA: 'BSBA', BSED: 'BSED', BSCE: 'BSCE' };
function programName(code?: string): string { return code ? (PROGRAMS[code] ?? code) : '—'; }

function markerIcon(status: SosAlert['status']) {
  const color = status === 'active' ? '#ff6b6b' : status === 'acknowledged' ? '#ffbf47' : '#3dd68c';
  const shape = status === 'active' ? '50%' : status === 'acknowledged' ? '6px' : '2px';
  const label = status === 'active' ? '!' : status === 'acknowledged' ? '…' : '✓';
  return L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;border-radius:${shape};background:${color};color:#111;display:grid;place-items:center;font-size:14px;font-weight:800;border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,.4)" aria-label="${status}">${label}</div>`,
    iconSize: [30, 30], iconAnchor: [15, 15],
  });
}

function FocusMap({ alert }: { alert: SosAlert | null }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (alert && hasUsableLocation(alert)) map.setView([alert.lat, alert.lng], Math.max(map.getZoom(), 17), { animate: true });
  }, [alert, map]);
  useEffect(() => {
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [map]);
  return null;
}

function waitingText(alert: SosAlert, now: number): { text: string; urgent: boolean; stale: boolean } {
  if (alert.status !== 'active') {
    if (alert.acknowledgedBy && alert.updatedAt) {
      const ms = Date.parse(alert.updatedAt) - Date.parse(alert.createdAt);
      if (Number.isFinite(ms) && ms >= 0) {
        const sec = Math.round(ms / 1000);
        if (sec < 60) return { text: `Acknowledged in ${sec} s`, urgent: false, stale: false };
        const min = Math.round(sec / 60);
        return { text: `Acknowledged in ${min} min`, urgent: false, stale: false };
      }
    }
    return { text: '', urgent: false, stale: false };
  }
  const ms = Math.max(0, now - Date.parse(alert.createdAt));
  const min = Math.floor(ms / 60000);
  const stale = ms > STALE_ALERT_MS;
  if (min < 1) return { text: 'Waiting < 1 min', urgent: false, stale };
  return { text: stale ? `Old alert · Waiting ${min} min` : `Waiting ${min} min`, urgent: min >= 2 || stale, stale };
}

function sortAlerts(alerts: SosAlert[]): SosAlert[] {
  const rank = (s: SosAlert['status']) => s === 'active' ? 0 : s === 'acknowledged' ? 1 : 2;
  return [...alerts].sort((a, b) => {
    const r = rank(a.status) - rank(b.status);
    if (r !== 0) return r;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

function applyFilter(alerts: SosAlert[], filter: AlertFilter, query: string): SosAlert[] {
  const q = query.trim().toLowerCase();
  return sortAlerts(alerts).filter((a) => {
    if (filter === 'open') return a.status === 'active';
    if (filter === 'acknowledged') return a.status === 'acknowledged';
    return true;
  }).filter((a) => !q || a.studentName.toLowerCase().includes(q) || a.studentIdNumber.toLowerCase().includes(q));
}

interface Props {
  user: DirectoryPerson;
  alerts: SosAlert[];
  broadcasts: Broadcast[];
  connection: ConnectionStatus;
  lastUpdatedAt: number | null;
  loaded: boolean;
  syncError: string | null;
  onRetry: () => void;
  tab: NavTab;
  announcement: string;
  notifyNote: string | null;
}

export function DashboardScreen({ user, alerts, broadcasts, loaded, syncError, onRetry, tab, announcement, notifyNote }: Props) {
  const [filter, setFilter] = useState<AlertFilter>('open');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [showMap, setShowMap] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
  const [showHelp, setShowHelp] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerDocked, setDrawerDocked] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1280 : false);
  const [recentIds, setRecentIds] = useState<Set<string>>(new Set());
  const prevActiveRef = useRef<Set<string>>(new Set());
  const initRef = useRef(false);

  // Broadcast form
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [bSeverity, setBSeverity] = useState<BroadcastSeverity>('info');
  const [bScope, setBScope] = useState<BroadcastScope>(user.adminLevel === 'campus' ? 'campus' : 'program');
  const [bProgram, setBProgram] = useState(user.adminProgram ?? 'BSIT');
  const [bBusy, setBBusy] = useState(false);
  const [bError, setBError] = useState<string | null>(null);
  const [bConfirmOpen, setBConfirmOpen] = useState(false);
  const [bSuccess, setBSuccess] = useState<string | null>(null);
  const [selectedBroadcast, setSelectedBroadcast] = useState<Broadcast | null>(null);

  // Settings
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const isCampusAdmin = user.adminLevel === 'campus';

  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);

  // Highlight new active alerts briefly
  useEffect(() => {
    const currentActive = new Set(alerts.filter((a) => a.status === 'active').map((a) => a.id));
    if (!initRef.current) { prevActiveRef.current = currentActive; initRef.current = true; return; }
    const fresh = [...currentActive].filter((id) => !prevActiveRef.current.has(id));
    prevActiveRef.current = currentActive;
    if (fresh.length > 0) {
      setRecentIds((prev) => new Set([...prev, ...fresh]));
      window.setTimeout(() => setRecentIds((prev) => { const n = new Set(prev); fresh.forEach((id) => n.delete(id)); return n; }), 4000);
    }
  }, [alerts]);

  const counts = useMemo(() => alertCounts(alerts, now), [alerts, now]);
  const filtered = useMemo(() => applyFilter(alerts, filter, query), [alerts, filter, query]);
  const unresolved = filtered.filter((a) => a.status !== 'resolved');
  const resolved = filtered.filter((a) => a.status === 'resolved');
  const selected = useMemo(() => alerts.find((a) => a.id === selectedId) ?? filtered[0] ?? null, [alerts, filtered, selectedId]);
  const selectedRef = useRef<SosAlert | null>(null);
  selectedRef.current = selected;
  const filteredRef = useRef<SosAlert[]>([]);
  filteredRef.current = filtered;
  const mappable = useMemo(() => filtered.filter(hasUsableLocation), [filtered]);

  useEffect(() => { if (!selectedId && filtered[0]) setSelectedId(filtered[0].id); }, [filtered, selectedId]);

  const tileKey = import.meta.env.VITE_MAPTILER_KEY as string | undefined;
  const tileUrl = tileKey ? `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${tileKey}` : null;

  async function onAcknowledge(alert: SosAlert) {
    setBusyId(alert.id); setActionError(null);
    try { await acknowledgeAlert(alert.id); } catch (e) { setActionError(e instanceof Error ? e.message : 'Could not acknowledge alert. Try again.'); }
    finally { setBusyId(null); }
  }
  async function onResolve(alert: SosAlert) {
    setBusyId(alert.id); setActionError(null);
    try { await resolveAlert(alert.id); } catch (e) { setActionError(e instanceof Error ? e.message : 'Could not resolve alert. Try again.'); }
    finally { setBusyId(null); }
  }

  // Keyboard shortcuts: A acknowledge, R resolve, Esc closes drawer
  const ackRef = useRef(onAcknowledge);
  const resRef = useRef(onResolve);
  ackRef.current = onAcknowledge;
  resRef.current = onResolve;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.key === 'Escape') { setDrawerOpen(false); setShowHelp(false); return; }
      const list = filteredRef.current;
      const cur = selectedRef.current;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (list.length === 0) return;
        e.preventDefault();
        const idx = cur ? list.findIndex((a) => a.id === cur.id) : -1;
        const next = e.key === 'ArrowDown' ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx <= 0 ? 0 : idx - 1);
        setSelectedId(list[next].id);
        return;
      }
      if (!cur) return;
      if (e.key === 'a' || e.key === 'A') { if (cur.status === 'active') void ackRef.current(cur); }
      if (e.key === 'r' || e.key === 'R') { if (cur.status === 'acknowledged') void resRef.current(cur); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const apply = () => setDrawerDocked(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const audienceLabel = isCampusAdmin
    ? (bScope === 'campus' ? 'all campus users' : `the ${programName(bProgram)} program`)
    : `the ${programName(user.adminProgram)} program`;

  async function doSendBroadcast() {
    setBError(null); setBSuccess(null); setBBusy(true);
    try {
      await createBroadcast({
        title: bTitle.trim(), message: bMessage.trim(), severity: bSeverity,
        scope: isCampusAdmin ? bScope : 'program',
        programCode: isCampusAdmin && bScope === 'campus' ? undefined : (isCampusAdmin ? bProgram : user.adminProgram),
      });
      setBTitle(''); setBMessage(''); setBSeverity('info'); setBConfirmOpen(false);
      setBSuccess('Broadcast sent.');
    } catch (err) { setBError(err instanceof Error ? err.message : 'Could not send broadcast. Try again.'); }
    finally { setBBusy(false); }
  }

  function submitBroadcast(e: FormEvent) {
    e.preventDefault();
    setBError(null); setBSuccess(null);
    if (!bTitle.trim() || !bMessage.trim()) { setBError('Enter a title and message before sending.'); return; }
    if (bSeverity === 'emergency') { setBConfirmOpen(true); return; }
    void doSendBroadcast();
  }

  async function onEndBroadcast(id: string) {
    setBError(null);
    try { await endBroadcast(id); setBSuccess('Broadcast ended.'); }
    catch (err) { setBError(err instanceof Error ? err.message : 'Could not end broadcast. Try again.'); }
  }

  async function onReset() {
    setResetError(null); setResetSuccess(null);
    if (resetConfirm !== 'RESET') { setResetError('Type RESET to confirm.'); return; }
    setResetBusy(true);
    try { await resetDemoData(); setResetConfirm(''); setResetSuccess('Demo data has been reset.'); }
    catch (err) { setResetError(err instanceof Error ? err.message : 'Could not reset data. Try again.'); }
    finally { setResetBusy(false); }
  }

  function copyText(text: string) { void navigator.clipboard?.writeText(text); }

  return (
    <main className="page" aria-live="off">
      <div className="sr-only" aria-live="assertive" aria-atomic="true">{announcement}</div>
      {notifyNote ? <p className="notice" role="status">{notifyNote}</p> : null}

      {!loaded && syncError ? (
        <ErrorState message={syncError} onRetry={onRetry} />
      ) : !loaded ? (
        <div className="stack" aria-busy="true" aria-label="Loading dashboard">
          <SkeletonRows rows={6} />
        </div>
      ) : tab === 'live' && (
        <>
          <div className="row-between">
            <div>
              <h1 className="page-title">Live response</h1>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.9375rem' }}>Active alerts first. Select an alert to see details.</p>
            </div>
            <div className="row">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp((s) => !s)} aria-expanded={showHelp}>Keyboard shortcuts</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowMap((s) => !s)}>{showMap ? 'Hide map' : 'Show map'}</button>
            </div>
          </div>

          {showHelp ? (
            <div className="card" role="note" style={{ fontSize: '0.875rem' }}>
              <strong>Keyboard shortcuts:</strong> <span className="kbd">A</span> acknowledge selected alert, <span className="kbd">R</span> resolve selected alert, <span className="kbd">Esc</span> close drawer. Arrow keys and Tab move through controls.
            </div>
          ) : null}

          <section className="row" aria-label="Alert summary filters">
            <button type="button" className="pill" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>
              <span className="dot" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--danger)' }} aria-hidden="true" />
              Active <span className="pill-count">{counts.active}</span>
            </button>
            <button type="button" className="pill" aria-pressed={filter === 'acknowledged'} onClick={() => setFilter('acknowledged')}>
              <span className="dot" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--warning)' }} aria-hidden="true" />
              Acknowledged <span className="pill-count">{counts.acknowledged}</span>
            </button>
            <button type="button" className="pill" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              <span className="dot" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)' }} aria-hidden="true" />
              Resolved today <span className="pill-count">{counts.resolvedToday}</span>
            </button>
            <div className="segmented" role="group" aria-label="Status filter" style={{ marginLeft: 'auto' }}>
              {(['open', 'acknowledged', 'all'] as AlertFilter[]).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'open' ? 'Open' : f === 'acknowledged' ? 'Acknowledged' : 'All'}
                </button>
              ))}
            </div>
          </section>

          <div className={showMap ? (drawerDocked && selected && drawerOpen ? 'live-grid docked' : 'live-grid') : ''}>
            <section className="card stack" aria-labelledby="queue-title" style={{ minWidth: 0 }}>
              <div className="row-between">
                <h2 id="queue-title" className="section-title">Alert queue</h2>
                <div className="field" style={{ minWidth: 220, margin: 0 }}>
                  <label htmlFor="alert-search" className="sr-only">Search by name or ID</label>
                  <div style={{ position: 'relative' }}>
                    <Search size={16} aria-hidden="true" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input id="alert-search" className="input" style={{ paddingLeft: 32 }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or ID" />
                  </div>
                </div>
              </div>

              {actionError ? <p className="field-error" role="alert">{actionError}</p> : null}

              {filtered.length === 0 ? (
                <EmptyState icon={Radio} title="No alerts right now" detail={query ? 'Try a different search or filter.' : 'New SOS alerts will appear here.'} />
              ) : (
                <div className="queue-list">
                  {unresolved.map((alert) => {
                    const w = waitingText(alert, now);
                    const isSelected = selected?.id === alert.id;
                    return (
                      <div key={alert.id}
                        className={`queue-card ${isSelected ? 'selected' : ''}`}
                        style={recentIds.has(alert.id) ? { animation: 'highlightRow 3s ease' } : undefined}
                        tabIndex={0}
                        aria-selected={isSelected}
                        onClick={() => { setSelectedId(alert.id); setDrawerOpen(true); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(alert.id); setDrawerOpen(true); } }}
                      >
                        <div className="queue-card-info">
                          <div className="row" style={{ gap: 'var(--space-2)' }}>
                            <strong className="queue-card-name">{alert.studentName}</strong>
                            <TypeBadge type={alert.emergencyType} />
                          </div>
                          <div className="muted" style={{ fontSize: '0.8125rem' }}>{alert.studentIdNumber} · {programName(alert.programCode)}</div>
                          {hasUsableLocation(alert) ? (
                            <>
                              <div style={{ fontSize: '0.875rem' }}>{alert.locationLabel || landmarkLabel(alert.lat, alert.lng)}</div>
                              <div className="muted" style={{ fontSize: '0.8125rem' }}>{locationSourceLabel(alert.locationSource)}</div>
                            </>
                          ) : null}
                          {alert.locationSource === 'manual' || alert.locationSource === 'unavailable' ? (
                            <div style={{ fontSize: '0.875rem', fontWeight: 700, color: alert.locationSource === 'unavailable' ? 'var(--danger)' : 'var(--warning)' }}>{locationWarning(alert.locationSource)}</div>
                          ) : null}
                          {w.text ? <div style={{ fontSize: '0.875rem', fontWeight: w.urgent ? 700 : 400, color: w.urgent ? 'var(--danger)' : undefined }}>{w.text}</div> : null}
                          {isStaleAlert(alert, now) ? <span className="badge badge-danger">Old alert</span> : null}
                        </div>
                        <div className="queue-card-action">
                          {alert.status === 'active' ? (
                            isStaleAlert(alert, now) ? (
                              <button type="button" className="btn btn-primary btn-sm" disabled={busyId === alert.id} onClick={() => void onResolve(alert)}>Resolve</button>
                            ) : (
                              <button type="button" className="btn btn-primary btn-sm" disabled={busyId === alert.id} onClick={() => void onAcknowledge(alert)}>Acknowledge</button>
                            )
                          ) : alert.status === 'acknowledged' ? (
                            <button type="button" className="btn btn-primary btn-sm" disabled={busyId === alert.id} onClick={() => void onResolve(alert)}>Resolve</button>
                          ) : null}
                          <StatusBadge status={alert.status} />
                        </div>
                      </div>
                    );
                  })}
                  {resolved.length > 0 ? (
                    <details className="queue-resolved">
                      <summary style={{ padding: '10px 12px', cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-muted)' }}>Earlier today ({resolved.length})</summary>
                      <div className="queue-list">
                        {resolved.map((alert) => (
                          <div key={alert.id} className={`queue-card ${selected?.id === alert.id ? 'selected' : ''}`} tabIndex={0}
                            onClick={() => { setSelectedId(alert.id); setDrawerOpen(true); }}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(alert.id); setDrawerOpen(true); } }}>
                            <div className="queue-card-info">
                              <div className="row" style={{ gap: 'var(--space-2)' }}><strong>{alert.studentName}</strong><TypeBadge type={alert.emergencyType} /></div>
                              <div className="muted" style={{ fontSize: '0.8125rem' }}>{alert.studentIdNumber} · {programName(alert.programCode)}</div>
                              <div style={{ fontSize: '0.875rem' }}>{alert.locationLabel || 'Unknown'}</div>
                            </div>
                            <div className="queue-card-action"><StatusBadge status={alert.status} /><span className="muted" style={{ fontSize: '0.875rem' }}>Resolved</span></div>
                          </div>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              )}

            </section>

            {showMap ? (
              <section className="card stack" aria-labelledby="map-title" style={{ minWidth: 0 }}>
                <h2 id="map-title" className="section-title">Map</h2>
                {!tileUrl ? (
                  <EmptyState icon={MapPin} title="Map tiles not configured" detail="Set VITE_MAPTILER_KEY in the admin-web build environment. Restrict the key by HTTP referrer in MapTiler." />
                ) : (
                  <div className="map" aria-label="Alert map" style={{ height: 'calc(100vh - 180px)', minHeight: 420 }}>
                    <MapContainer center={[CAMPUS.center.lat, CAMPUS.center.lng]} zoom={CAMPUS.zoom} style={{ height: '100%', width: '100%' }}>
                      <TileLayer attribution='&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url={tileUrl} />
                      <FocusMap alert={selected} />
                      {mappable.map((alert) => (
                        <Marker key={alert.id} position={[alert.lat, alert.lng]} icon={markerIcon(alert.status)} eventHandlers={{ click: () => { setSelectedId(alert.id); setDrawerOpen(true); } }}>
                          <Popup><strong>{alert.studentName}</strong><br />{alert.status} · {alert.emergencyType ?? 'other'} · {alert.locationLabel || landmarkLabel(alert.lat, alert.lng)}</Popup>
                        </Marker>
                      ))}
                    </MapContainer>
                  </div>
                )}
                {filtered.some((a) => !hasUsableLocation(a)) ? (
                  <p className="muted" style={{ fontSize: '0.875rem', margin: 0 }}>{filtered.filter((a) => !hasUsableLocation(a)).length} alert(s) have no usable location and are not plotted.</p>
                ) : null}
              </section>
            ) : null}
            {drawerDocked && selected ? (
        <Drawer open={drawerOpen && !!selected} title="Alert details" onClose={() => setDrawerOpen(false)} docked footer={selected ? (
          selected.status === 'active' ? <button type="button" className="btn btn-primary" disabled={busyId === selected.id} onClick={() => void onAcknowledge(selected)}>Acknowledge alert</button>
          : selected.status === 'acknowledged' ? <button type="button" className="btn btn-primary" disabled={busyId === selected.id} onClick={() => void onResolve(selected)}>Resolve alert</button>
          : <span className="muted">Alert resolved</span>
        ) : undefined}>
          {selected ? (
          <>
            <div className="stack-sm">
              <div className="row-between"><strong style={{ fontSize: '1.125rem' }}>{selected.studentName}</strong><StatusBadge status={selected.status} /></div>
              <div className="muted" style={{ fontSize: '0.9375rem' }}>{selected.studentIdNumber} · {programName(selected.programCode)}</div>
              <div className="row"><TypeBadge type={selected.emergencyType} /></div>
            </div>
            <div className="stack-sm">
              <div className="field-label"><MapPin size={14} aria-hidden="true" style={{ verticalAlign: 'middle' }} /> Location</div>
              {hasUsableLocation(selected) ? (
                <>
                  <div>{selected.locationLabel || landmarkLabel(selected.lat, selected.lng)}</div>
                  <div className="muted" style={{ fontSize: '0.875rem' }}>Source: {locationSourceLabel(selected.locationSource)} · <span className="mono">{selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}</span></div>
                  <a href={mapsUrl(selected.lat, selected.lng)} target="_blank" rel="noreferrer">Open in Maps</a>
                </>
              ) : null}
            </div>
            <div className="card card-raised stack-sm">
              <div className="row-between">
                <div>
                  <div className="field-label">Trusted contact</div>
                  {selected.caregiverName ? <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{selected.caregiverName}</div> : null}
                  {selected.caregiverPhone ?? selected.studentContact ? <a href={`tel:${selected.caregiverPhone ?? selected.studentContact}`} style={{ fontSize: '1.25rem', fontWeight: 700 }}>{selected.caregiverPhone ?? selected.studentContact}</a> : <span className="muted">No contact listed</span>}
                </div>
                {selected.caregiverPhone ?? selected.studentContact ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText(selected.caregiverPhone ?? selected.studentContact!)}><Copy size={16} aria-hidden="true" />Copy</button> : null}
              </div>
              {!selected.caregiverPhone && !selected.studentContact ? <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>Add a trusted contact number so responders can reach them.</p> : null}
            </div>
            <div className="stack-sm">
              <div className="field-label">Disability note</div>
              <div>{selected.studentDisability || 'None listed'}</div>
            </div>
            {locationWarning(selected.locationSource) ? <p className="notice" role="status">{locationWarning(selected.locationSource)}</p> : null}
            <div className="stack-sm">
              <div className="field-label">Status timeline</div>
              <ul className="list">
                <li className="list-item"><strong>Created:</strong> {formatDateTime(selected.createdAt)}</li>
                <li className="list-item"><strong>Updated:</strong> {formatDateTime(selected.updatedAt)}</li>
                {selected.acknowledgedBy ? <li className="list-item"><strong>Acknowledged by:</strong> {selected.acknowledgedBy}</li> : null}
                {selected.resolvedAt ? <li className="list-item"><strong>Resolved at:</strong> {formatDateTime(selected.resolvedAt)}</li> : null}
              </ul>
            </div>
          </>
          ) : null}
        </Drawer>
      ) : null}
          </div>
        </>
      )}

      {loaded && tab === 'broadcasts' && (
        <div className="stack">
          <div><h1 className="page-title">Broadcasts</h1><p className="muted" style={{ margin: '4px 0 0' }}>Send updates to students and responders.</p></div>
          {bError ? <p className="field-error" role="alert">{bError}</p> : null}
          {bSuccess ? <p className="toast toast-success" role="status">{bSuccess}</p> : null}
          <div className="grid-2">
            <section className="card stack" aria-labelledby="compose-title">
              <h2 id="compose-title" className="section-title">Compose broadcast</h2>
              <form className="stack" onSubmit={submitBroadcast}>
                <div className="field">
                  <label htmlFor="b-title">Title</label>
                  <input id="b-title" value={bTitle} onChange={(e) => setBTitle(e.target.value)} maxLength={120} />
                  <p className="field-hint">{bTitle.length}/120</p>
                </div>
                <div className="field">
                  <label htmlFor="b-message">Message</label>
                  <textarea id="b-message" value={bMessage} onChange={(e) => setBMessage(e.target.value)} maxLength={500} rows={4} />
                  <p className="field-hint">{bMessage.length}/500</p>
                </div>
                <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="field-label" style={{ marginBottom: 8 }}>Severity</legend>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
                    {([
                      ['info','Info', Info, 'General information'],
                      ['warning','Advisory', AlertTriangle, 'Important notice'],
                      ['emergency','Emergency', Siren, 'Immediate action'],
                    ] as [BroadcastSeverity, string, typeof Info, string][]).map(([v,l,Icon,desc]) => (
                      <label key={v} className="card" style={{ cursor: 'pointer', padding: 12, borderColor: bSeverity===v ? 'var(--accent)' : 'var(--border)', background: bSeverity===v ? 'var(--accent-soft)' : 'var(--surface)' }}>
                        <input type="radio" name="severity" value={v} checked={bSeverity===v} onChange={() => setBSeverity(v)} style={{ position: 'absolute', opacity: 0 }} />
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700 }}><Icon size={18} aria-hidden="true" />{l}</div>
                        <div className="muted" style={{ fontSize: '0.8125rem', marginTop: 4 }}>{desc}</div>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="row">
                  <div className="field" style={{ flex: 1, minWidth: 180 }}>
                    <label htmlFor="b-scope">Audience</label>
                    {isCampusAdmin ? (
                      <select id="b-scope" value={bScope} onChange={(e) => setBScope(e.target.value as BroadcastScope)}>
                        <option value="campus">All campus</option>
                        <option value="program">Specific program</option>
                      </select>
                    ) : <input id="b-scope" value={programName(user.adminProgram)} disabled readOnly />}
                  </div>
                  {isCampusAdmin && bScope === 'program' ? (
                    <div className="field" style={{ flex: 1, minWidth: 180 }}>
                      <label htmlFor="b-program">Program</label>
                      <select id="b-program" value={bProgram} onChange={(e) => setBProgram(e.target.value)}>
                        {Object.keys(PROGRAMS).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  ) : null}
                </div>
                <div><button type="submit" className="btn btn-primary" disabled={bBusy}>{bBusy ? 'Sending…' : 'Send broadcast'}</button></div>
              </form>
            </section>

            <section className="card stack" aria-labelledby="preview-title">
              <h2 id="preview-title" className="section-title">Live preview</h2>
              <div className="card card-raised stack-sm">
                <div className="row-between">
                  <strong>{bTitle || 'Broadcast title'}</strong>
                  <span className={`badge ${bSeverity === 'emergency' ? 'badge-danger' : bSeverity === 'warning' ? 'badge-warning' : 'badge-info'}`}>{bSeverity === 'warning' ? 'Advisory' : bSeverity}</span>
                </div>
                <p style={{ margin: 0 }}>{bMessage || 'Your message will appear here.'}</p>
                <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>Audience: {audienceLabel}</p>
              </div>
            </section>
          </div>

          <section className="card stack" aria-labelledby="history-title">
            <h2 id="history-title" className="section-title">Broadcast history</h2>
            {broadcasts.length === 0 ? <EmptyState icon={Megaphone} title="No broadcasts yet" detail="Broadcasts you send will appear here." /> : (
              <ul className="list">
                {[...broadcasts].sort((a,b)=> (a.active===b.active?0:a.active?-1:1) || Date.parse(b.createdAt)-Date.parse(a.createdAt)).map((b) => (
                  <li key={b.id} className="list-item clickable" tabIndex={0} onClick={() => setSelectedBroadcast(b)} onKeyDown={(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelectedBroadcast(b);}}}>
                    <div className="row-between">
                      <div>
                        <strong>{b.title}</strong> <span className={`badge ${b.severity === 'emergency' ? 'badge-danger' : b.severity === 'warning' ? 'badge-warning' : 'badge-info'}`}>{b.severity === 'warning' ? 'Advisory' : b.severity}</span>
                        <div className="muted" style={{ fontSize: '0.8125rem' }}>{b.scope === 'campus' ? 'Campus' : programName(b.programCode)} · {formatDateTime(b.createdAt)} · {b.active ? 'Active' : 'Ended'}</div>
                      </div>
                      {b.active ? <button type="button" className="btn btn-sm" onClick={(e) => { e.stopPropagation(); void onEndBroadcast(b.id); }}>End broadcast</button> : null}
                    </div>
                    <p style={{ margin: '8px 0 0' }}>{b.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {loaded && tab === 'settings' && isCampusAdmin && (
        <section className="card stack" aria-labelledby="settings-title" style={{ maxWidth: 720 }}>
          <div><h1 id="settings-title" className="page-title">Settings</h1><p className="muted" style={{ margin: '4px 0 0' }}>Campus admin controls.</p></div>
          <div className="stack-sm">
            <h2 className="section-title">Reset demo data</h2>
            <p className="muted" style={{ margin: 0 }}>This clears alerts and broadcasts and restores demo data. Only campus admins can do this.</p>
            {resetError ? <p className="field-error" role="alert">{resetError}</p> : null}
            {resetSuccess ? <p className="toast toast-success" role="status">{resetSuccess}</p> : null}
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="reset-confirm">Type RESET to confirm</label>
              <input id="reset-confirm" value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} />
            </div>
            <div><button type="button" className="btn btn-danger" disabled={resetBusy} onClick={() => void onReset()}>{resetBusy ? 'Resetting…' : 'Reset demo data'}</button></div>
          </div>
        </section>
      )}

      {!drawerDocked ? (
        <Drawer open={drawerOpen && !!selected} title="Alert details" onClose={() => setDrawerOpen(false)} docked={drawerDocked} footer={selected ? (
          selected.status === 'active' ? <button type="button" className="btn btn-primary" disabled={busyId === selected.id} onClick={() => void onAcknowledge(selected)}>Acknowledge alert</button>
          : selected.status === 'acknowledged' ? <button type="button" className="btn btn-primary" disabled={busyId === selected.id} onClick={() => void onResolve(selected)}>Resolve alert</button>
          : <span className="muted">Alert resolved</span>
        ) : undefined}>
          {selected ? (
            <>
              <div className="stack-sm">
                <div className="row-between"><strong style={{ fontSize: '1.125rem' }}>{selected.studentName}</strong><StatusBadge status={selected.status} /></div>
                <div className="muted" style={{ fontSize: '0.9375rem' }}>{selected.studentIdNumber} · {programName(selected.programCode)}</div>
                <div className="row"><TypeBadge type={selected.emergencyType} /></div>
              </div>
              <div className="stack-sm">
                <div className="field-label"><MapPin size={14} aria-hidden="true" style={{ verticalAlign: 'middle' }} /> Location</div>
                {hasUsableLocation(selected) ? (
                  <>
                    <div>{selected.locationLabel || landmarkLabel(selected.lat, selected.lng)}</div>
                    <div className="muted" style={{ fontSize: '0.875rem' }}>Source: {locationSourceLabel(selected.locationSource)} · <span className="mono">{selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}</span></div>
                    <a href={mapsUrl(selected.lat, selected.lng)} target="_blank" rel="noreferrer">Open in Maps</a>
                  </>
                ) : null}
              </div>
              <div className="card card-raised stack-sm">
                <div className="row-between">
                  <div>
                    <div className="field-label">Trusted contact</div>
                    {selected.caregiverName ? <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{selected.caregiverName}</div> : null}
                    {selected.caregiverPhone ?? selected.studentContact ? <a href={`tel:${selected.caregiverPhone ?? selected.studentContact}`} style={{ fontSize: '1.25rem', fontWeight: 700 }}>{selected.caregiverPhone ?? selected.studentContact}</a> : <span className="muted">No contact listed</span>}
                  </div>
                  {selected.caregiverPhone ?? selected.studentContact ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyText(selected.caregiverPhone ?? selected.studentContact!)}><Copy size={16} aria-hidden="true" />Copy</button> : null}
                </div>
                {!selected.caregiverPhone && !selected.studentContact ? <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>Add a trusted contact number so responders can reach them.</p> : null}
              </div>
              <div className="stack-sm">
                <div className="field-label">Disability note</div>
                <div>{selected.studentDisability || 'None listed'}</div>
              </div>
              {locationWarning(selected.locationSource) ? <p className="notice" role="status">{locationWarning(selected.locationSource)}</p> : null}
              <div className="stack-sm">
                <div className="field-label">Status timeline</div>
                <ul className="list">
                  <li className="list-item"><strong>Created:</strong> {formatDateTime(selected.createdAt)}</li>
                  <li className="list-item"><strong>Updated:</strong> {formatDateTime(selected.updatedAt)}</li>
                  {selected.acknowledgedBy ? <li className="list-item"><strong>Acknowledged by:</strong> {selected.acknowledgedBy}</li> : null}
                  {selected.resolvedAt ? <li className="list-item"><strong>Resolved at:</strong> {formatDateTime(selected.resolvedAt)}</li> : null}
                </ul>
              </div>
            </>
          ) : null}
        </Drawer>
      ) : null}
      <Drawer open={!!selectedBroadcast} title="Broadcast details" onClose={() => setSelectedBroadcast(null)} footer={selectedBroadcast?.active ? <button type="button" className="btn btn-danger" onClick={() => { if (selectedBroadcast) { void onEndBroadcast(selectedBroadcast.id); setSelectedBroadcast(null); } }}>End broadcast</button> : undefined}>
        {selectedBroadcast ? (
          <div className="stack">
            <div className="row-between"><strong style={{ fontSize: '1.125rem' }}>{selectedBroadcast.title}</strong><span className={`badge ${selectedBroadcast.severity === 'emergency' ? 'badge-danger' : selectedBroadcast.severity === 'warning' ? 'badge-warning' : 'badge-info'}`}>{selectedBroadcast.severity === 'warning' ? 'Advisory' : selectedBroadcast.severity}</span></div>
            <p style={{ margin: 0 }}>{selectedBroadcast.message}</p>
            <dl className="detail" style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px 12px' }}>
              <dt style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Audience</dt><dd style={{ margin: 0 }}>{selectedBroadcast.scope === 'campus' ? 'All campus' : programName(selectedBroadcast.programCode)}</dd>
              <dt style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Sent by</dt><dd style={{ margin: 0 }}>{selectedBroadcast.createdByName}</dd>
              <dt style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Created</dt><dd style={{ margin: 0 }}>{formatDateTime(selectedBroadcast.createdAt)}</dd>
              <dt style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Status</dt><dd style={{ margin: 0 }}>{selectedBroadcast.active ? 'Active' : `Ended ${formatDateTime(selectedBroadcast.endedAt)}`}</dd>
            </dl>
          </div>
        ) : null}
      </Drawer>

      <Dialog open={bConfirmOpen} title="Confirm emergency broadcast" onClose={() => setBConfirmOpen(false)}>
        <p>This will send an <strong>Emergency</strong> broadcast to <strong>{audienceLabel}</strong>.</p>
        <div className="card card-raised stack-sm" style={{ marginBottom: 16 }}>
          <strong>{bTitle}</strong>
          <p style={{ margin: 0 }}>{bMessage}</p>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setBConfirmOpen(false)}>Cancel</button>
          <button type="button" className="btn btn-danger" disabled={bBusy} onClick={() => void doSendBroadcast()}>{bBusy ? 'Sending…' : 'Send emergency'}</button>
        </div>
      </Dialog>
    </main>
  );
}
