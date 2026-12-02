import { useState, type FormEvent } from 'react';
import { requestLoginCode, verifyLoginCode } from '../lib/api';
import { clearSession, saveSession } from '../lib/session';
import type { DirectoryPerson } from '../types';

interface Props {
  onSignedIn: (user: DirectoryPerson) => void;
  notice?: string | null;
}

export function LoginScreen({ onSignedIn, notice }: Props) {
  const [step, setStep] = useState<'id' | 'code'>('id');
  const [idNumber, setIdNumber] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submitId(e: FormEvent) {
    e.preventDefault();
    const id = idNumber.trim();
    if (!id) { setError('Enter your school ID number.'); return; }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await requestLoginCode(id);
      setStep('code');
      setInfo('A 6-digit code was sent. Enter it below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request a code.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    const id = idNumber.trim();
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) { setError('Enter the 6-digit code.'); return; }
    setBusy(true);
    setError(null);
    try {
      const result = await verifyLoginCode(id, cleanCode);
      if (result.user.role !== 'admin') {
        clearSession();
        setStep('id');
        setCode('');
        setError('This dashboard is for administrators.');
        return;
      }
      saveSession({ token: result.token, user: result.user });
      onSignedIn(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <main className="card login-card stack" aria-labelledby="login-title">
        <div>
          <h1 id="login-title">Luwas Admin</h1>
          <p className="muted">Sign in to manage alerts and broadcasts.</p>
        </div>

        {notice ? <p className="error" role="status">{notice}</p> : null}
        {error ? <p className="error" role="alert">{error}</p> : null}
        {info ? <p className="muted" role="status">{info}</p> : null}

        {step === 'id' ? (
          <form className="stack" onSubmit={submitId}>
            <div className="field">
              <label htmlFor="school-id">School ID number</label>
              <input
                id="school-id"
                name="idNumber"
                autoComplete="username"
                inputMode="text"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
                disabled={busy}
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? 'Sending code…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form className="stack" onSubmit={submitCode}>
            <div className="field">
              <label htmlFor="code">6-digit code</label>
              <input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="row">
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
              <button
                className="btn"
                type="button"
                disabled={busy}
                onClick={() => { setStep('id'); setCode(''); setError(null); setInfo(null); }}
              >
                Use a different ID
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
