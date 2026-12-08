'use client';

/**
 * Main Navigation Component
 * Includes auth state from AuthProvider (provided at root layout level)
 */

import { Icon } from '@/lib/components/ui/Icon';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Notifications } from './Notifications';
import { AccountMenu } from './AccountMenu';
import { ThemeToggle } from './ThemeToggle';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';

const navigation = [
  { name: 'Dashboard', href: '/', icon: 'dashboard' },
  { name: 'Clients', href: '/clients', icon: 'clients' },
  { name: 'Campaigns', href: '/campaigns', icon: 'campaigns' },
  { name: 'Templates', href: '/templates', icon: 'templates' },
  { name: 'Messages', href: '/messages', icon: 'messages' },
] as const;

export function Navigation() {
  const pathname = usePathname();
  const { user, isAuthenticated, error } = useAuth();

  const sending = useQuery({ queryKey: ['sending-status', user?.id], enabled: isAuthenticated, queryFn: async () => { const response = await api.getSendingStatus(); if (!response.success) throw new Error(response.error); return response.data; } });

  return (
    <nav className="bg-surface/80 backdrop-blur-sm text-primary fixed inset-x-0 top-0 z-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center">
            <Link href="/" className="flex items-center gap-2 text-xl font-bold">
              <Icon name="smartphone" size={24} />
              <span>SMS Platform</span>
            </Link>
          </div>
          {isAuthenticated && <div className="flex space-x-1">
            {navigation.map((item) => {
              const isActive = item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-surface-hover text-primary'
                      : 'text-secondary hover:bg-raised hover:text-primary'
                  }`}
                >
                  <Icon name={item.icon} />
                  {item.name}
                </Link>
              );
            })}
          </div>}
          <div className="flex items-center gap-4">
            {!isAuthenticated && <ThemeToggle />}
            {isAuthenticated ? (
              <>
                <Notifications key={user!.id} />
                {sending.data?.enabled === false && <span className="text-xs text-warning" title="Clients, templates, and campaigns remain available. No SMS is sent.">Local only · SMS off</span>}
                {error && <span role="alert" className="text-xs text-danger">{error}</span>}
                <AccountMenu key={user!.id} />
              </>
            ) : pathname !== '/login' ? (
              <Link
                href="/login"
                className="text-sm bg-action hover:bg-action-hover text-action-foreground px-4 py-2 rounded-lg transition-colors"
              >
                Login
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </nav>
  );
}

export default Navigation;