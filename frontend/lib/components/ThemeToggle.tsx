'use client';
import type { Ref } from 'react';
import { useTheme } from '@/lib/theme/useTheme';
import { Icon } from './ui/Icon';

export function ThemeToggle({ menuItem = false, buttonRef }: { menuItem?: boolean; buttonRef?: Ref<HTMLButtonElement> }) {
  const { theme, setTheme } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} mode`;
  return (
    <button ref={buttonRef} type="button" role={menuItem ? 'menuitem' : undefined} aria-label={label} title={label}
      className={menuItem
        ? 'flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-secondary hover:bg-surface-hover focus:bg-surface-hover focus:outline-none'
        : 'flex h-10 w-10 items-center justify-center rounded-full text-secondary transition-colors hover:bg-raised hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'}
      onClick={() => setTheme(next)}>
      <Icon name={next === 'light' ? 'sun' : 'moon'} />
      {menuItem && <span>{next === 'light' ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  );
}
