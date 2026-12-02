import type { DirectoryPerson } from '../types';

interface Props {
  user: DirectoryPerson;
  onSignOut: () => void;
}

export function DashboardScreen({ user, onSignOut }: Props) {
  const program = user.adminLevel === 'campus' ? 'All programs' : (user.adminProgram ?? 'Program');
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
        <p className="muted">Live alerts, map, and broadcasts will appear in the next steps.</p>
      </div>
    </main>
  );
}
