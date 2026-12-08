'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '@/lib/contexts/AuthContext';

export function AccountMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstItem = useRef<HTMLButtonElement>(null);
  const name = (user?.email.split('@')[0] || 'Account')
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase());
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('');

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent | FocusEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const showMenu = () => {
    setOpen(true);
    requestAnimationFrame(() => firstItem.current?.focus());
  };
  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      if (await logout()) router.push('/login');
    } finally { setLoggingOut(false); }
  };

  return (
    <div ref={root} className="app-theme relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label={`Account menu for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'account-menu' : undefined}
        title={name}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line-strong bg-surface-hover text-sm font-semibold text-primary transition-colors hover:bg-surface-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        onClick={() => open ? setOpen(false) : showMenu()}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); showMenu(); }
        }}
      >
        {initials}
      </button>
      {open && (
        <div className="absolute right-0 mt-3 w-56 overflow-hidden rounded-lg border border-line bg-surface text-primary shadow-lg">
          <div className="border-b border-line px-4 py-3">
            <p className="font-medium">{name}</p>
            <p className="mt-0.5 truncate text-xs text-muted">{user?.email}</p>
          </div>
          <div id="account-menu" role="menu" aria-label={`${name} account`} className="p-1" onKeyDown={event => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')];
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
          }}>
            <ThemeToggle menuItem buttonRef={firstItem} />
            <button type="button" role="menuitem" className="w-full rounded px-3 py-2 text-left text-sm hover:bg-surface-hover focus:bg-surface-hover focus:outline-none" onClick={() => { setOpen(false); router.push('/account'); }}>Account &amp; security</button>
            <button
              type="button"
              role="menuitem"
              disabled={loggingOut}
              className="w-full rounded px-3 py-2 text-left text-sm hover:bg-surface-hover focus:bg-surface-hover focus:outline-none disabled:opacity-50"
              onClick={() => { void handleLogout(); }}
            >
              {loggingOut ? 'Logging out…' : 'Log out'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
