'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type StaffAccount } from '@/lib/api';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useRequireAuth } from '@/lib/components/ProtectedRoute';

export default function AccountPage() {
  useRequireAuth();
  const { user } = useAuth();
  const router = useRouter();
  const cache = useQueryClient();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminVerified, setAdminVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [recovery, setRecovery] = useState<{ email: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const staff = useQuery({ queryKey: ['staff'], enabled: user?.role === 'ADMIN', queryFn: async () => {
    const result = await api.getStaff(); if (!result.success || !result.data) throw new Error(result.error || 'Could not load accounts'); return result.data;
  } });
  const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-primary';
  const button = 'rounded-lg bg-action px-3 py-1.5 text-action-foreground hover:bg-action-hover disabled:opacity-50';
  const endSession = () => { window.dispatchEvent(new Event('sms-session-expired')); router.replace('/login'); };
  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice('');
    if (newPassword !== confirmPassword) { setError('New passwords do not match.'); return; }
    setBusy(true);
    try { const result = await api.changePassword(currentPassword, newPassword); if (!result.success) setError(result.error || 'Could not change password'); else endSession(); } finally { setBusy(false); }
  };
  const createStaff = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice(''); setRecovery(null);
    try {
      const result = await api.createStaff(staffEmail, staffPassword);
      if (!result.success) { setError(result.error || 'Could not create account'); return; }
      setStaffEmail(''); setStaffPassword(''); setNotice('Staff account created. Your session is unchanged.'); await cache.invalidateQueries({ queryKey: ['staff'] });
    } finally { setBusy(false); }
  };
  const verifyAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setVerifying(true); setAdminVerified(false); setVerificationError('');
    try {
      const result = await api.verifyAdminPassword(adminPassword);
      if (result.success) setAdminVerified(true);
      else { setVerificationError(result.error || 'Could not verify your password'); setAdminPassword(''); }
    } finally { setBusy(false); setVerifying(false); }
  };
  const manage = async (target: StaffAccount, action: 'toggle' | 'recovery') => {
    if (!adminVerified || !adminPassword || busy) return;
    setBusy(true); setError(''); setNotice(''); setRecovery(null);
    try {
      if (action === 'recovery') {
        const result = await api.createRecovery(target.id, adminPassword);
        if (!result.success || !result.data) setError(result.error || 'Could not create recovery link');
        else { setRecovery({ email: target.email, url: result.data.url }); setNotice('Recovery link created. It expires in 30 minutes and can be used once.'); }
      } else {
        const result = await api.setStaffDisabled(target.id, !target.disabledAt, adminPassword);
        if (!result.success) setError(result.error || 'Could not update account');
        else { setNotice(target.disabledAt ? 'Account enabled. Sign in again to continue.' : 'Account disabled and its sessions revoked.'); await cache.invalidateQueries({ queryKey: ['staff'] }); }
      }
    } finally { setAdminPassword(''); setAdminVerified(false); setBusy(false); }
  };
  if (!user) return null;
  return <div className="app-theme mx-auto max-w-4xl p-6">
    <div className="mb-6 border-b border-line-strong pb-6"><h1 className="text-2xl font-bold text-primary">Account & security</h1><p className="mt-1 text-secondary">{user.email}</p></div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-danger-soft p-3 text-danger">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg bg-success-soft p-3 text-success">{notice}</p>}
    <section className="rounded-xl border border-line bg-surface p-6"><h2 className="text-lg font-semibold text-primary">Change password</h2><p className="mt-1 text-sm text-muted">Use 12 or more characters, up to 72 UTF-8 bytes. Changing your password signs out every session.</p>
      <form onSubmit={changePassword} className="mt-4 max-w-md space-y-3">
        <label className="block text-sm text-secondary">Current password<input type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className={field} /></label>
        <label className="block text-sm text-secondary">New password<input type="password" autoComplete="new-password" required minLength={12} value={newPassword} onChange={e => setNewPassword(e.target.value)} className={field} /></label>
        <label className="block text-sm text-secondary">Confirm new password<input type="password" autoComplete="new-password" required minLength={12} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={field} /></label>
        <button disabled={busy} className={button}>{busy ? 'Working…' : 'Change password and sign out'}</button>
      </form>
      <div className="mt-6 border-t border-line pt-4"><button disabled={busy} className="text-sm text-danger hover:text-danger-hover disabled:opacity-50" onClick={async () => { setBusy(true); setError(''); try { const result = await api.logoutAll(); if (result.success) endSession(); else setError(result.error || 'Could not sign out'); } finally { setBusy(false); } }}>Sign out all sessions</button></div>
    </section>
    {user.role === 'ADMIN' && <section className="mt-6 rounded-xl border border-line bg-surface p-6"><h2 className="text-lg font-semibold text-primary">Staff accounts</h2><p className="mt-1 text-sm text-muted">New accounts have the staff role. Administrator accounts cannot be disabled here.</p>
      <form onSubmit={createStaff} className="my-4 grid items-end gap-3 sm:grid-cols-3">
        <label className="text-sm text-secondary">Staff email<input type="email" required autoComplete="off" value={staffEmail} onChange={e => setStaffEmail(e.target.value)} className={field} /></label>
        <label className="text-sm text-secondary">Initial password<input type="password" required minLength={12} autoComplete="new-password" value={staffPassword} onChange={e => setStaffPassword(e.target.value)} className={field} /></label>
        <button disabled={busy} className={button}>Create staff account</button>
      </form>
      <form onSubmit={verifyAdmin} className="rounded-lg border border-line bg-raised/50 p-4">
        <h3 className="font-medium text-primary">Verify to manage accounts</h3>
        <p id="admin-verification-help" className="mt-1 text-sm text-muted">Enter your administrator password and select Verify password to enable recovery links and account controls. Verify again after each action.</p>
        <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:items-end">
          <label className="w-full max-w-md text-sm text-secondary">Your password to manage accounts<input type="password" required disabled={busy} autoComplete="current-password" aria-describedby="admin-verification-help admin-verification-status" value={adminPassword} onChange={e => { setAdminPassword(e.target.value); setAdminVerified(false); setVerificationError(''); }} className={field} /></label>
          <button disabled={busy || !adminPassword || adminVerified} className={`${button} shrink-0`}>{verifying ? 'Verifying…' : adminVerified ? 'Verified' : 'Verify password'}</button>
        </div>
        <p id="admin-verification-status" role="status" className={`mt-2 text-sm ${adminVerified ? 'text-success' : 'text-muted'}`}>{adminVerified ? 'Password verified. Choose an account action below.' : 'Account controls are locked until you verify your password.'}</p>
        {verificationError && <p role="alert" className="mt-2 text-sm text-danger">{verificationError}</p>}
      </form>
      {staff.isPending && <p className="mt-3 text-muted">Loading accounts…</p>}{staff.error && <p role="alert" className="mt-3 text-danger">{staff.error.message}</p>}
      <ul className="mt-4 divide-y divide-line">{staff.data?.map(target => <li key={target.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium text-primary">{target.email}</p><p className="text-xs text-muted">{target.role} · {target.disabledAt ? 'Disabled' : 'Active'}</p></div><div className="flex gap-3 text-sm">{!target.disabledAt && <button disabled={busy || !adminVerified} className="text-accent disabled:text-subtle" onClick={() => { void manage(target, 'recovery'); }}>Create recovery link</button>}{target.role !== 'ADMIN' && <button disabled={busy || !adminVerified} className="text-danger disabled:text-subtle" onClick={() => { void manage(target, 'toggle'); }}>{target.disabledAt ? 'Enable account' : 'Disable account'}</button>}</div></li>)}</ul>
      {recovery && <div className="mt-4 rounded-lg border border-warning-line bg-warning-soft p-3"><label className="text-sm text-warning">Private recovery link for {recovery.email}<input readOnly aria-label="Private recovery link" value={recovery.url} className={field} onFocus={e => e.target.select()} /></label><p className="mt-2 text-xs text-warning">Give this link directly to the account owner. Anyone with it can set that account’s password.</p><button onClick={() => setRecovery(null)} className="mt-2 text-sm text-warning">Hide link</button></div>}
    </section>}
  </div>;
}
