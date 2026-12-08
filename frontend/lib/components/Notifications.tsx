'use client';
import { Icon } from '@/lib/components/ui/Icon';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api, type SiteNotification } from '@/lib/api';
import { useAuth } from '@/lib/contexts/AuthContext';

export function Notifications() {
  const { user } = useAuth();
  const router = useRouter();
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<SiteNotification | null>(null);
  const [older, setOlder] = useState<SiteNotification[]>([]);
  const [next, setNext] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState('');
  const latest = useRef<string | null | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const queryKey = ['notifications', user!.id];
  const query = useQuery({ queryKey, refetchInterval: 10000, refetchOnWindowFocus: true, queryFn: async () => {
    const response = await api.getNotifications();
    if (!response.success || !response.data) throw new Error(response.error || 'Notifications unavailable');
    const first = response.data.items[0];
    if (latest.current !== undefined && first && first.id !== latest.current && !first.readAt) setToast(first);
    latest.current = first?.id || null;
    return response.data;
  } });
  const read = useMutation({ mutationFn: async (id?: string) => {
    const result = id ? await api.readNotification(id) : await api.readAllNotifications();
    if (!result.success) throw new Error(result.error || 'Could not update notifications');
  }, onSuccess: (_data, id) => {
    setOlder(items => items.map(item => !id || item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
    void cache.invalidateQueries({ queryKey });
  } });
  const close = () => { setOpen(false); trigger.current?.focus(); };
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    const onClick = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey); document.addEventListener('mousedown', onClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, [open]);
  const visit = (item: SiteNotification) => { read.mutate(item.id); setToast(null); close(); router.push(item.href); };
  const items = [...(query.data?.items || []), ...older].filter((item, index, list) => list.findIndex(other => other.id === item.id) === index);
  const cursor = next === undefined ? query.data?.nextCursor : next;
  const more = async () => {
    if (!cursor) return;
    setLoadingMore(true); setPageError('');
    try {
      const result = await api.getNotifications(cursor);
      if (!result.success || !result.data) throw new Error(result.error || 'Could not load older notifications');
      setOlder(items => [...items, ...result.data!.items]); setNext(result.data.nextCursor);
    } catch (error) { setPageError(error instanceof Error ? error.message : 'Could not load older notifications'); }
    finally { setLoadingMore(false); }
  };
  return <div ref={root} className="app-theme relative">
    <button ref={trigger} type="button" aria-label={`Notifications, ${query.data?.unreadCount || 0} unread`} aria-expanded={open} aria-controls="site-notifications" title="Notifications" className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:bg-surface-hover hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" onClick={() => setOpen(value => !value)}>
      <Icon name="bell" size={21} />
      {!!query.data?.unreadCount && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-action-foreground ring-2 ring-surface">
        {query.data.unreadCount > 99 ? '99+' : query.data.unreadCount}
      </span>}
    </button>
    {open && <section id="site-notifications" aria-label="Notifications" className="absolute right-0 mt-3 w-80 max-w-[90vw] rounded-lg border border-line bg-surface text-primary shadow-lg">
      <div className="flex justify-between border-b border-line p-3"><h2 className="font-semibold">Notifications</h2><button type="button" className="text-xs text-accent" onClick={() => read.mutate(undefined)} disabled={read.isPending}>Mark all read</button></div>
      {(query.error || read.error || pageError) && <p role="alert" className="p-3 text-sm text-danger">{pageError || query.error?.message || read.error?.message} <button onClick={() => { void query.refetch(); read.reset(); }}>Retry</button></p>}
      <div className="max-h-96 overflow-y-auto">
        {query.isPending ? <p className="p-4 text-sm">Loading…</p> : !items.length && <p className="p-4 text-sm text-muted">No notifications yet.</p>}
        {items.map(item => <button key={item.id} type="button" className={`block w-full border-b border-line p-3 text-left text-sm hover:bg-raised ${item.readAt ? '' : 'bg-accent-soft font-medium'}`} onClick={() => visit(item)}>
          {!item.readAt && <span className="sr-only">Unread: </span>}{item.title}<time className="mt-1 block text-xs font-normal text-muted" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
        </button>)}
        {cursor && <button className="w-full p-3 text-sm text-accent" disabled={loadingMore} onClick={() => { void more(); }}>{loadingMore ? 'Loading…' : 'Older notifications'}</button>}
      </div>
    </section>}
    {toast && <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-50 flex max-w-sm gap-3 rounded-lg border border-line bg-surface p-4 text-sm text-primary shadow-lg">
      <button type="button" className="text-left" onClick={() => visit(toast)}>{toast.title}<span className="mt-1 block text-accent">Open</span></button>
      <button type="button" aria-label="Dismiss popup" onClick={() => setToast(null)}><Icon name="x" size={16} /></button>
    </div>}
  </div>;
}
