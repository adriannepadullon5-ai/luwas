import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { acknowledgeAlert, createBroadcast, endBroadcast, resetDemoData, resolveAlert } from '../lib/api';
import { alertCounts, emergencyTypeLabel, filterAlerts, hasUsableLocation, locationSourceLabel, locationWarning, statusLabel, type AlertFilter } from '../lib/alerts';
import { formatDateTime, mapsUrl, timeAgo } from '../lib/format';
import { useMonitoring } from '../hooks/useMonitoring';
import type { Broadcast, BroadcastSeverity, BroadcastScope, DirectoryPerson, SosAlert } from '../types';

type Tab = 'dashboard' | 'map' | 'broadcasts' | 'settings';

const PROGRAMS: Record<string, string> = {
  BSIT: 'BSIT',
  BSN: 'BSN',
  BSBA: 'BSBA',
  BSED: 'BSED',
  BSCE: 'BSCE',
};

function programName(code?: string): string {
  if (!code) return '—';
  return PROGRAMS[code] ?? code;
}

function statusIcon(status: SosAlert['status']): string {
  if (status === 'active') return '●';
  if (status === 'acknowledged') return '◐';
  return '✓';
}

function statusClass(status: SosAlert['status']): string {
  if (status === 'active') return 'badge badge-active';
  if (status === 'acknowledged') return 'badge badge-acknowledged';
  return 'badge badge-resolved';
}

function markerIcon(status: SosAlert['status']) {
  const color = status === 'active' ? '#b42318' : status === 'acknowledged' ? '#b54708' : '#027a48';
  const shape = status === 'active' ? '50%' : status === 'acknowledged' ? '6px' : '2px';
  const label = status === 'active' ? '!' : status === 'acknowledged' ? '…' : '✓';
  return L.divIcon({
    className: '',
    html: `<div style="width:28px;height:28px;border-radius:${shape};background:${color};color:white;display:grid;place-items:center;font-size:14px;font-weight:700;border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,.35)">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function FocusMap({ alert }: { alert: SosAlert | null }) {
  const map = useMap();
  useEffect(() => {
    if (alert && hasUsableLocation(alert)) {
      map.setView([alert.lat, alert.lng], Math.max(map.getZoom(), 17), { animate: true });
    }
  }, [alert, map]);
  return null;
}

function StatusBadge({ status }: { status: SosAlert['status'] }) {
  return <span className={statusClass(status)}><span aria-hidden="true">{statusIcon(status)}</span> {statusLabel(status)}</span>;
}

function AlertDetail({ alert }: { alert: SosAlert | null }) {
  if (!alert) {
    return <div className="card"><p className="muted">Select an alert to see details.</p></div>;
  }
  const warning = locationWarning(alert.locationSource);
  const coords = `${alert.lat.toFixed(5)}, ${alert.lng.toFixed(5)}`;
  return (
    <aside className="card stack detail" aria-labelledby="alert-detail-title">
      <h2 id="alert-detail-title" className="section-title">Alert details</h2>
      <dl>
        <dt>Student</dt><dd>{alert.studentName}</dd>
        <dt>ID</dt><dd className="mono">{alert.studentIdNumber}</dd>
        <dt>Program</dt><dd>{programName(alert.programCode)}</dd>
        <dt>Disability note</dt><dd>{alert.studentDisability || 'None listed'}</dd>
        <dt>Trusted contact</dt>
        <dd>
          {alert.studentContact ? <a href={`tel:${alert.studentContact}`}>{alert.studentContact}</a> : 'No contact listed'}
        </dd>
        <dt>Emergency type</dt><dd>{emergencyTypeLabel(alert.emergencyType)}</dd>
        <dt>Status</dt><dd><StatusBadge status={alert.status} /></dd>
        <dt>Location</dt><dd>{alert.locationLabel || 'Unknown location'}</dd>
        <dt>Location source</dt><dd>{locationSourceLabel(alert.locationSource)}</dd>
        <dt>Coordinates</dt><dd className="mono">{coords}</dd>
      </dl>
      {warning ? <p className="notice" role="status">{warning}</p> : null}
      {hasUsableLocation(alert) ? (
        <p><a href={mapsUrl(alert.lat, alert.lng)} target="_blank" rel="noreferrer">Open in Maps</a></p>
      ) : null}
      <div>
        <h3 className="section-title" style={{ fontSize: '1rem' }}>Timeline</h3>
        <ul className="list">
          <li className="list-item"><strong>Created:</strong> {formatDateTime(alert.createdAt)}</li>
          <li className="list-item"><strong>Updated:</strong> {formatDateTime(alert.updatedAt)}</li>
          {alert.acknowledgedBy ? <li className="list-item"><strong>Acknowledged by:</strong> {alert.acknowledgedBy}</li> : null}
          {alert.resolvedAt ? <li className="list-item"><strong>Resolved at:</strong> {formatDateTime(alert.resolvedAt)}</li> : null}
        </ul>
      </div>
    </aside>
  );
}

interface Props {
  user: DirectoryPerson;
  alerts: SosAlert[];
  broadcasts: Broadcast[];
  onSignOut: () => void;
}

export function DashboardScreen({ user, alerts, broadcasts, onSignOut }: Props) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [filter, setFilter] = useState<AlertFilter>('open');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Broadcast form
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [bSeverity, setBSeverity] = useState<BroadcastSeverity>('info');
  const [bScope, setBScope] = useState<BroadcastScope>(user.adminLevel === 'campus' ? 'campus' : 'program');
  const [bProgram, setBProgram] = useState(user.adminProgram ?? 'BSIT');
  const [bBusy, setBBusy] = useState(false);
  const [bError, setBError] = useState<string | null>(null);
  const [bConfirm, setBConfirm] = useState(false);

  // Settings
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const isCampusAdmin = user.adminLevel === 'campus';
  const monitoringState = useMonitoring(alerts);
  const counts = useMemo(() => alertCounts(alerts), [alerts]);
  const filtered = useMemo(() => filterAlerts(alerts, filter, query), [alerts, filter, query]);
  const selected = useMemo(() => alerts.find((a) => a.id === selectedId) ?? filtered[0] ?? null, [alerts, filtered, selectedId]);
  const mappable = useMemo(() => filtered.filter(hasUsableLocation), [filtered]);
  const unmapped = useMemo(() => filtered.filter((a) => !hasUsableLocation(a)), [filtered]);

  useEffect(() => {
    if (!selectedId && filtered[0]) setSelectedId(filtered[0].id);
  }, [filtered, selectedId]);

  const tileKey = import.meta.env.VITE_MAPTILER_KEY as string | undefined;
  const tileUrl = tileKey
    ? `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${tileKey}`
    : null;

  async function onAcknowledge(alert: SosAlert) {
    setBusyId(alert.id); setActionError(null);
    try { await acknowledgeAlert(alert.id); } catch (e) { setActionError(e instanceof Error ? e.message : 'Action failed.'); }
    finally { setBusyId(null); }
  }
  async function onResolve(alert: SosAlert) {
    setBusyId(alert.id); setActionError(null);
    try { await resolveAlert(alert.id); } catch (e) { setActionError(e instanceof Error ? e.message : 'Action failed.'); }
    finally { setBusyId(null); }
  }

  async function submitBroadcast(e: React.FormEvent) {
    e.preventDefault();
    setBError(null);
    if (!bTitle.trim() || !bMessage.trim()) { setBError('Title and message are required.'); return; }
    if (bSeverity === 'emergency' && !bConfirm) { setBConfirm(true); return; }
    setBBusy(true);
    try {
      await createBroadcast({
        title: bTitle.trim(),
        message: bMessage.trim(),
        severity: bSeverity,
        scope: isCampusAdmin ? bScope : 'program',
        programCode: isCampusAdmin && bScope === 'campus' ? undefined : (isCampusAdmin ? bProgram : user.adminProgram),
      });
      setBTitle(''); setBMessage(''); setBSeverity('info'); setBConfirm(false);
    } catch (err) { setBError(err instanceof Error ? err.message : 'Could not send broadcast.'); }
    finally { setBBusy(false); }
  }

  async function onEndBroadcast(id: string) {
    setBError(null);
    try { await endBroadcast(id); } catch (err) { setBError(err instanceof Error ? err.message : 'Could not end broadcast.'); }
  }

  async function onReset() {
    setResetError(null);
    if (resetConfirm !== 'RESET') { setResetError('Type RESET to confirm.'); return; }
    setResetBusy(true);
    try { await resetDemoData(); setResetConfirm(''); }
    catch (err) { setResetError(err instanceof Error ? err.message : 'Could not reset data.'); }
    finally { setResetBusy(false); }
  }

  const audienceLabel = isCampusAdmin
    ? (bScope === 'campus' ? 'all campus users' : `the ${programName(bProgram)} program`)
    : `the ${programName(user.adminProgram)} program`;

  return (
    <>
      <header className="topbar">
        <div>
          <p className="brand" style={{ marginBottom: 0 }}>Luwas Admin</p>
          <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>{user.name} · {isCampusAdmin ? 'Campus admin' : `Program admin (${programName(user.adminProgram)})`}</p>
        </div>
        <div className="topbar-actions">
          {monitoringState.monitoring ? (
            <>
              <span className="badge badge-info" aria-label="Monitoring is on">Monitoring on</span>
              <button className="btn btn-sm" type="button" onClick={monitoringState.toggleMute}>
                {monitoringState.muted ? 'Unmute' : 'Mute'}
              </button>
              <button className="btn btn-sm" type="button" onClick={monitoringState.stopMonitoring}>Stop monitoring</button>
            </>
          ) : (
            <button className="btn btn-primary btn-sm" type="button" onClick={() => void monitoringState.startMonitoring()}>
              Start monitoring
            </button>
          )}
          <button className="btn" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <main className="page stack">
        <div className="sr-only" aria-live="assertive" aria-atomic="true">{monitoringState.announcement}</div>
        {monitoringState.notifyNote ? <p className="notice" role="status">{monitoringState.notifyNote}</p> : null}
        <nav className="tab-row" aria-label="Dashboard sections">
          {(['dashboard', 'map', 'broadcasts', ...(isCampusAdmin ? ['settings'] : [])] as Tab[]).map((t) => (
            <button key={t} type="button" className="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </nav>

        {tab === 'dashboard' && (
          <>
            <section className="stats" aria-label="Alert counts">
              <div className="stat"><p className="stat-label">Active</p><p className="stat-value">{counts.active}</p></div>
              <div className="stat"><p className="stat-label">Acknowledged</p><p className="stat-value">{counts.acknowledged}</p></div>
              <div className="stat"><p className="stat-label">Resolved today</p><p className="stat-value">{counts.resolvedToday}</p></div>
            </section>

            <div className="grid-2">
              <section className="card stack" aria-labelledby="needs-response-title">
                <div className="toolbar">
                  <div>
                    <h2 id="needs-response-title" className="section-title">Needs response</h2>
                    <p className="muted" style={{ margin: 0 }}>Newest alerts first.</p>
                  </div>
                  <div className="row">
                    <div className="field">
                      <label htmlFor="filter">Filter</label>
                      <select id="filter" value={filter} onChange={(e) => setFilter(e.target.value as AlertFilter)}>
                        <option value="open">Open</option>
                        <option value="acknowledged">Acknowledged</option>
                        <option value="all">All</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="search">Search by name or ID</label>
                      <input id="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or ID" />
                    </div>
                  </div>
                </div>
                {actionError ? <p className="error" role="alert">{actionError}</p> : null}
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Student</th><th>ID</th><th>Program</th><th>Time</th><th>Emergency</th><th>Location</th><th>Status</th><th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.length === 0 ? (
                        <tr><td colSpan={8} className="muted">No alerts match this view.</td></tr>
                      ) : filtered.map((alert) => (
                        <tr
                          key={alert.id}
                          className={`clickable ${selected?.id === alert.id ? 'selected' : ''}`}
                          tabIndex={0}
                          aria-selected={selected?.id === alert.id}
                          onClick={() => setSelectedId(alert.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(alert.id); } }}
                        >
                          <td>{alert.studentName}</td>
                          <td className="mono">{alert.studentIdNumber}</td>
                          <td>{programName(alert.programCode)}</td>
                          <td>{timeAgo(alert.createdAt)}</td>
                          <td>{emergencyTypeLabel(alert.emergencyType)}</td>
                          <td>{alert.locationLabel || 'Unknown'}</td>
                          <td><StatusBadge status={alert.status} /></td>
                          <td>
                            {alert.status === 'active' ? (
                              <button type="button" className="btn btn-primary btn-sm" disabled={busyId === alert.id} onClick={(e) => { e.stopPropagation(); void onAcknowledge(alert); }}>Acknowledge</button>
                            ) : alert.status === 'acknowledged' ? (
                              <button type="button" className="btn btn-primary btn-sm" disabled={busyId === alert.id} onClick={(e) => { e.stopPropagation(); void onResolve(alert); }}>Resolve</button>
                            ) : <span className="muted">Done</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <AlertDetail alert={selected} />
            </div>
          </>
        )}

        {tab === 'map' && (
          <section className="card stack" aria-labelledby="map-title">
            <h2 id="map-title" className="section-title">Map</h2>
            <p className="muted" style={{ margin: 0 }}>Select an alert in the table to focus its pin. Pins use shape and label, not color only.</p>
            {!tileUrl ? (
              <p className="notice">Map tiles are not configured. Set <code>VITE_MAPTILER_KEY</code> in admin-web build config. Restrict the key by HTTP referrer in the MapTiler dashboard.</p>
            ) : (
              <div className="map" aria-label="Alert map">
                <MapContainer center={[10.295, 123.896]} zoom={16} style={{ height: '100%', width: '100%' }}>
                  <TileLayer
                    attribution='&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url={tileUrl}
                  />
                  <FocusMap alert={selected} />
                  {mappable.map((alert) => (
                    <Marker key={alert.id} position={[alert.lat, alert.lng]} icon={markerIcon(alert.status)} eventHandlers={{ click: () => setSelectedId(alert.id) }}>
                      <Popup>
                        <strong>{alert.studentName}</strong><br />
                        {statusLabel(alert.status)} · {emergencyTypeLabel(alert.emergencyType)}
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </div>
            )}
            <div className="grid-2">
              <div className="stack">
                <h3 className="section-title" style={{ fontSize: '1rem' }}>Mapped alerts</h3>
                <ul className="list">
                  {mappable.map((alert) => (
                    <li key={alert.id}>
                      <button type="button" className="list-item" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setSelectedId(alert.id)}>
                        <strong>{alert.studentName}</strong> — <StatusBadge status={alert.status} /><br />
                        <span className="muted">{alert.locationLabel || 'Unknown location'}</span>
                      </button>
                    </li>
                  ))}
                  {mappable.length === 0 ? <li className="muted">No alerts with a usable location.</li> : null}
                </ul>
              </div>
              <div className="stack">
                <h3 className="section-title" style={{ fontSize: '1rem' }}>No usable location</h3>
                <ul className="list">
                  {unmapped.map((alert) => (
                    <li key={alert.id} className="list-item">
                      <strong>{alert.studentName}</strong> — <StatusBadge status={alert.status} /><br />
                      <span className="muted">{locationWarning(alert.locationSource) ?? 'No usable location.'}</span>
                    </li>
                  ))}
                  {unmapped.length === 0 ? <li className="muted">All alerts in this view have a usable location.</li> : null}
                </ul>
              </div>
            </div>
          </section>
        )}

        {tab === 'broadcasts' && (
          <section className="stack">
            <div className="card stack">
              <h2 className="section-title">Send broadcast</h2>
              {bError ? <p className="error" role="alert">{bError}</p> : null}
              <form className="stack" onSubmit={submitBroadcast}>
                <div className="field">
                  <label htmlFor="b-title">Title</label>
                  <input id="b-title" value={bTitle} onChange={(e) => setBTitle(e.target.value)} maxLength={120} />
                </div>
                <div className="field">
                  <label htmlFor="b-message">Message</label>
                  <textarea id="b-message" value={bMessage} onChange={(e) => setBMessage(e.target.value)} maxLength={500} rows={4} />
                </div>
                <div className="row">
                  <div className="field">
                    <label htmlFor="b-severity">Severity</label>
                    <select id="b-severity" value={bSeverity} onChange={(e) => { setBSeverity(e.target.value as BroadcastSeverity); setBConfirm(false); }}>
                      <option value="info">Info</option>
                      <option value="warning">Advisory</option>
                      <option value="emergency">Emergency</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="b-scope">Audience</label>
                    {isCampusAdmin ? (
                      <select id="b-scope" value={bScope} onChange={(e) => setBScope(e.target.value as BroadcastScope)}>
                        <option value="campus">All campus</option>
                        <option value="program">Specific program</option>
                      </select>
                    ) : (
                      <input id="b-scope" value={programName(user.adminProgram)} disabled readOnly />
                    )}
                  </div>
                  {isCampusAdmin && bScope === 'program' ? (
                    <div className="field">
                      <label htmlFor="b-program">Program</label>
                      <select id="b-program" value={bProgram} onChange={(e) => setBProgram(e.target.value)}>
                        {Object.keys(PROGRAMS).map((code) => <option key={code} value={code}>{code}</option>)}
                      </select>
                    </div>
                  ) : null}
                </div>

                <div className="card" style={{ background: 'var(--surface-alt)' }}>
                  <h3 className="section-title" style={{ fontSize: '1rem' }}>Live preview</h3>
                  <p><strong>{bTitle || 'Broadcast title'}</strong></p>
                  <p>{bMessage || 'Broadcast message'}</p>
                  <p className="muted">Severity: {bSeverity === 'warning' ? 'Advisory' : bSeverity[0].toUpperCase() + bSeverity.slice(1)} · Audience: {audienceLabel}</p>
                </div>

                {bConfirm ? (
                  <div className="notice" role="alert">
                    <p style={{ marginTop: 0 }}><strong>Confirm emergency broadcast</strong></p>
                    <p>This will send an Emergency broadcast to {audienceLabel}.</p>
                    <div className="row">
                      <button type="submit" className="btn btn-danger" disabled={bBusy}>{bBusy ? 'Sending…' : 'Send emergency'}</button>
                      <button type="button" className="btn" onClick={() => setBConfirm(false)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div><button type="submit" className="btn btn-primary" disabled={bBusy}>{bBusy ? 'Sending…' : 'Send broadcast'}</button></div>
                )}
              </form>
            </div>

            <div className="card stack">
              <h2 className="section-title">Broadcast history</h2>
              <ul className="list">
                {broadcasts.length === 0 ? <li className="muted">No broadcasts yet.</li> : broadcasts.map((b) => (
                  <li key={b.id} className="list-item">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <strong>{b.title}</strong> <span className="muted">({b.severity === 'warning' ? 'Advisory' : b.severity})</span>
                        <div className="muted" style={{ fontSize: '0.875rem' }}>{b.scope === 'campus' ? 'Campus' : programName(b.programCode)} · {formatDateTime(b.createdAt)} · {b.active ? 'Active' : 'Ended'}</div>
                      </div>
                      {b.active ? <button type="button" className="btn btn-sm" onClick={() => void onEndBroadcast(b.id)}>End</button> : null}
                    </div>
                    <p style={{ margin: '0.5rem 0 0' }}>{b.message}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {tab === 'settings' && isCampusAdmin && (
          <section className="card stack" aria-labelledby="settings-title">
            <h2 id="settings-title" className="section-title">Settings</h2>
            <div className="stack">
              <h3 className="section-title" style={{ fontSize: '1rem' }}>Reset demo data</h3>
              <p className="muted">This clears alerts and broadcasts and restores demo data. Only campus admins can do this.</p>
              {resetError ? <p className="error" role="alert">{resetError}</p> : null}
              <div className="field" style={{ maxWidth: 320 }}>
                <label htmlFor="reset-confirm">Type RESET to confirm</label>
                <input id="reset-confirm" value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} />
              </div>
              <div><button type="button" className="btn btn-danger" disabled={resetBusy} onClick={() => void onReset()}>{resetBusy ? 'Resetting…' : 'Reset demo data'}</button></div>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
