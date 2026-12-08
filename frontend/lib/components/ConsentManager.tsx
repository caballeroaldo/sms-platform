'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { consentFields, consentLabels, type ConsentType } from '@/lib/consent';
import type { Client } from '@/lib/types';
import { Modal } from './Modal';

export function ConsentManager({ client, onClose }: { client: Client; onClose: () => void }) {
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [consentType, setType] = useState<ConsentType>('SMS');
  const [status, setStatus] = useState<'GRANTED' | 'REVOKED'>('GRANTED');
  const [source, setSource] = useState('written');
  const [evidence, setEvidence] = useState('');
  const [collectedAt, setCollectedAt] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const query = useQuery({ queryKey: ['consents', client.id, page], queryFn: async () => {
    const result = await api.getConsents(client.id, page); if (!result.success || !result.data) throw new Error(result.error || 'Could not load consent'); return result.data;
  } });
  const current = query.data?.client;
  const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-primary';
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.recordConsent(client.id, { consentType, status, source, evidence, collectedAt: new Date(collectedAt).toISOString(), confirmed });
      if (!result.success) { setError(result.error || 'Could not save consent'); return; }
      setEvidence(''); setConfirmed(false); setPage(1); setNotice('Consent recorded.');
      await cache.invalidateQueries();
    } catch { setError('Enter a valid collection date.'); } finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title={`Consent — ${client.firstName} ${client.lastName}`} size="lg">
    <p className="text-sm text-secondary">{client.phone}. Permission applies to this number. Importing a client does not establish consent.</p>
    {query.isPending && <p className="mt-3 text-muted">Loading consent…</p>}
    {query.error && <p role="alert" className="mt-3 text-danger">{query.error.message}</p>}
    {current && <dl className="my-4 grid grid-cols-2 gap-3 text-sm">{(Object.keys(consentLabels) as ConsentType[]).map(type => <div key={type} className="rounded-lg bg-raised p-3"><dt className="text-secondary">{consentLabels[type]}</dt><dd className="mt-1 font-medium text-primary">{type === 'SMS' && current.optedOut ? 'Revoked / opted out' : ({ GRANTED: 'Granted', REVOKED: 'Revoked', UNKNOWN: 'Not recorded' }[current[consentFields[type]] || 'UNKNOWN'])}</dd></div>)}</dl>}
    <form onSubmit={submit} className="space-y-3 border-t border-line pt-4">
      <h3 className="font-semibold text-primary">Record a consent change</h3>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-secondary">Permission<select className={field} value={consentType} onChange={e => { setType(e.target.value as ConsentType); setConfirmed(false); }}>{(Object.keys(consentLabels) as ConsentType[]).map(type => <option key={type} value={type}>{consentLabels[type]}</option>)}</select></label>
        <label className="text-sm text-secondary">Action<select className={field} value={status} onChange={e => { setStatus(e.target.value as 'GRANTED' | 'REVOKED'); setConfirmed(false); }}><option value="GRANTED">Grant permission</option><option value="REVOKED">Revoke permission</option></select></label>
        <label className="text-sm text-secondary">Source<select className={field} value={source} onChange={e => setSource(e.target.value)}><option value="written">Written permission</option><option value="web_form">Web form</option><option value="verbal">Verbal record</option><option value="import_review">Verified existing record</option><option value="operator">Operator record</option></select></label>
        <label className="text-sm text-secondary">Collected on<input type="datetime-local" step="1" required className={field} value={collectedAt} onChange={e => setCollectedAt(e.target.value)} /></label>
      </div>
      <label className="block text-sm text-secondary">Evidence or reference<textarea required minLength={10} maxLength={2000} rows={2} className={field} value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="Describe the permission and where the supporting record is stored." /></label>
      {status === 'GRANTED' && <label className="flex items-start gap-2 text-sm text-secondary"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />I verified permission for this number and the selected purpose.</label>}
      <p className="text-xs text-muted">SMS permission is required before granting a specific purpose. Revoking SMS also revokes every purpose and stops pending messages. An already submitted message cannot be recalled.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}{notice && <p role="status" className="text-sm text-success">{notice}</p>}
      <button disabled={busy || !current} className="rounded-lg bg-action px-3 py-1.5 text-action-foreground hover:bg-action-hover disabled:opacity-50">{busy ? 'Saving…' : 'Record consent'}</button>
    </form>
    <div className="mt-5 border-t border-line pt-4"><h3 className="font-semibold text-primary">Consent history</h3>
      {!query.data?.history.length && <p className="mt-2 text-sm text-muted">No recorded changes.</p>}
      <ol className="divide-y divide-line">{query.data?.history.map(item => <li key={item.id} className="py-3 text-sm"><p className="font-medium text-primary">{consentLabels[item.consentType]} — {item.status === 'UNKNOWN' ? 'Not verified' : item.status === 'GRANTED' ? 'Granted' : 'Revoked'}</p><p className="text-secondary">{item.evidence || 'Legacy record without supporting evidence.'}</p><p className="text-xs text-muted">Source: {item.source} · {item.recordedBy || 'Legacy record'} · {item.phone || 'Number not recorded'}</p><p className="text-xs text-muted">Collected: {item.collectedAt ? new Date(item.collectedAt).toLocaleString() : 'Unknown'} · Recorded: {new Date(item.timestamp).toLocaleString()}</p></li>)}</ol>
      {query.data && query.data.pages > 1 && <div className="mt-3 flex items-center justify-between text-sm"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>{page} / {query.data.pages}</span><button disabled={page >= query.data.pages} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
  </Modal>;
}
