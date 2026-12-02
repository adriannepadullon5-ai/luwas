import type { Broadcast, DirectoryPerson, SosAlert } from '../types';

interface Props {
  user: DirectoryPerson;
  alerts: SosAlert[];
  broadcasts: Broadcast[];
  onSignOut: () => void;
}

export function DashboardScreen({ user, alerts, broadcasts, onSignOut }: Props) {
  const program = user.adminLevel === 'campus' ? 'All programs' : (user.adminProgram ?? 'Program');
  const active = alerts.filter((a) => a.status === 'active').length;
  return (
    <main className="page stack" aria-labelledby="dashboard-title">
      <div className="card stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h1 id="dashboard-title" style={{ margin: 0, fontSize: '1.5rem' }}>Dashboard</h1>
            <p className="muted" style={{ margin: '0.25rem 0 0' }}>
              Signed in as {user.name} ({program})
            </p>
          </div>
          <button className="btn" type="button" onClick={onSignOut}>Sign out</button>
        </div>
        <p className="muted">
          Live data connected. Active alerts: {active}. Broadcasts: {broadcasts.length}.
        </p>
        <p className="muted">Full dashboard, map, and broadcasts will be added in the next steps.</p>
      </div>
    </main>
  );
}
