'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-primary';
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    if (password !== confirmation) { setError('Passwords do not match.'); return; }
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
    setBusy(true);
    try {
      const result = await api.resetPassword(token, password);
      if (!result.success) { setError(result.error || 'Could not reset password'); return; }
      window.history.replaceState(null, '', '/reset-password');
      window.dispatchEvent(new Event('sms-session-expired'));
      setPassword(''); setConfirmation(''); setDone(true);
    } finally { setBusy(false); }
  };
  return <div className="app-theme flex min-h-[calc(100dvh-4rem)] items-center justify-center p-6"><div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8"><h1 className="text-2xl font-bold text-primary">Reset password</h1>
    {done ? <p role="status" className="mt-4 text-success">Password updated. All previous sessions have been signed out.</p> : <><p className="mt-2 text-sm text-muted">Use the private recovery link supplied by your administrator. It expires after 30 minutes and works once.</p>
    <form className="mt-5 space-y-4" onSubmit={submit}>
      <label className="block text-sm text-secondary">New password<input required type="password" autoComplete="new-password" minLength={12} value={password} onChange={e => setPassword(e.target.value)} className={field} /></label>
      <label className="block text-sm text-secondary">Confirm password<input required type="password" autoComplete="new-password" minLength={12} value={confirmation} onChange={e => setConfirmation(e.target.value)} className={field} /></label>
      <p className="text-xs text-muted">At least 12 characters, up to 72 UTF-8 bytes.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button disabled={busy} className="rounded-lg bg-action px-3 py-2 text-action-foreground hover:bg-action-hover disabled:opacity-50">{busy ? 'Updating…' : 'Reset password'}</button>
    </form></>}
    <Link href="/login" className="mt-5 inline-block text-sm text-accent">Back to sign in</Link>
  </div></div>;
}
