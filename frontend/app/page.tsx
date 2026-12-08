'use client';

/**
 * Dashboard Page
 * Main overview of SMS platform metrics
 */

import { Icon } from '@/lib/components/ui/Icon';
import { useDashboardStats, useMessages, useCampaigns } from '@/lib/hooks/useApi';
import { StatCard, LoadingScreen, StatusBadge } from '@/lib/components/ui';
import { useRequireAuth } from '@/lib/components/ProtectedRoute';
import Link from 'next/link';

export default function DashboardPage() {
  // Protect this route - redirect to login if not authenticated
  useRequireAuth();

  const { data: stats, isLoading: statsLoading, error: statsError } = useDashboardStats();
  const { data: messagesData } = useMessages({ limit: 5 });
  const { data: campaignsData } = useCampaigns({ status: 'RUNNING' });

  // Log errors for debugging
  if (statsError) {
    console.error('Dashboard stats error:', statsError);
  }

  const attempted = (stats?.sentMessages || 0) + (stats?.failedMessages || 0);
  const deliveryRate = attempted ? Math.round(((stats?.deliveredMessages || 0) / attempted) * 100) : 0;
  const failureRate = attempted ? Math.round(((stats?.failedMessages || 0) / attempted) * 100) : 0;

  // Show loading state if any data is loading
  if (statsLoading) {
    return (
      <div className="p-8">
        <LoadingScreen message="Loading dashboard..." />
      </div>
    );
  }

  // Use API data only - no mock fallback
  const recentMessages = messagesData?.messages || [];
  const activeCampaigns = campaignsData?.campaigns || [];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Page Header - Dark theme matching navigation */}
      <div className="mb-8 pb-6 border-b border-line-strong">
        <h1 className="text-2xl font-bold text-primary">Dashboard</h1>
        <p className="text-secondary mt-1">Overview of your SMS platform metrics</p>
      </div>

      {/* Error State */}
      {statsError && (
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4 mb-6">
          <p className="font-semibold">Failed to load dashboard data</p>
          <p className="text-sm mt-1">{String(statsError)}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-2 text-sm text-accent hover:text-accent-hover"
          >
            Click to reload
          </button>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total Clients"
          value={stats?.totalClients || 0}
          subtitle={`${stats?.optedInClients || 0} opted in`}
          icon="clients"
        />
        <StatCard
          title="Messages Sent"
          value={stats?.sentMessages || 0}
          subtitle={`${deliveryRate}% delivery rate`}
          icon="campaigns"
        />
        <StatCard
          title="Active Campaigns"
          value={stats?.activeCampaigns || 0}
          subtitle={`${stats?.totalCampaigns || 0} total`}
          icon="campaigns"
        />
        <StatCard
          title="Templates"
          value={stats?.templatesCount || 0}
          subtitle="Message templates"
          icon="templates"
        />
      </div>

      {/* Detail Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Messages */}
        <div className="bg-surface rounded-xl border border-line">
          <div className="p-6 border-b border-line">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-primary">Recent Messages</h2>
              <Link href="/messages" className="text-sm text-accent hover:text-accent-hover">
                View all <Icon name="arrow-right" size={14} />
              </Link>
            </div>
          </div>
          <div className="divide-y divide-line/60">
            {recentMessages.length === 0 ? (
              <div className="p-6 text-center text-muted">No messages yet</div>
            ) : (
              recentMessages.map((msg) => (
                <div key={msg.id} className="p-4 flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-primary truncate">
                      {msg.client?.firstName} {msg.client?.lastName}
                    </p>
                    <p className="text-xs text-muted truncate">{msg.content}</p>
                  </div>
                  <StatusBadge status={msg.type === 'inbound' ? 'INBOUND' : msg.status} size="sm" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active Campaigns */}
        <div className="bg-surface rounded-xl border border-line">
          <div className="p-6 border-b border-line">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-primary">Active Campaigns</h2>
              <Link href="/campaigns" className="text-sm text-accent hover:text-accent-hover">
                View all <Icon name="arrow-right" size={14} />
              </Link>
            </div>
          </div>
          <div className="divide-y divide-line/60">
            {activeCampaigns.length === 0 ? (
              <div className="p-6 text-center text-muted">No active campaigns</div>
            ) : (
              activeCampaigns.map((campaign) => (
                <div key={campaign.id} className="p-4 flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-primary truncate">
                      {campaign.name}
                    </p>
                    <p className="text-xs text-muted">
                      {campaign.template?.name || 'No template'}
                    </p>
                  </div>
                  <StatusBadge status={campaign.status} size="sm" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Delivery Rate */}
        <div className="bg-surface rounded-xl border border-line p-6">
          <h2 className="text-lg font-semibold text-primary mb-4">Delivery Performance</h2>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-secondary">Delivered</span>
                <span className="font-medium text-secondary">{deliveryRate}%</span>
              </div>
              <div className="h-2 bg-raised rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{ width: `${deliveryRate}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-secondary">Failed</span>
                <span className="font-medium text-secondary">
                  {failureRate}%
                </span>
              </div>
              <div className="h-2 bg-raised rounded-full overflow-hidden">
                <div
                  className="h-full bg-red-400 rounded-full"
                  style={{
                    width: `${failureRate}%`
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-surface rounded-xl border border-line p-6">
          <h2 className="text-lg font-semibold text-primary mb-4">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/clients"
              className="flex flex-col items-center gap-2 p-4 bg-raised hover:bg-surface-hover border border-line rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Icon name="clients" size={24} className="text-secondary" />
              <span className="text-sm font-medium text-secondary">Add Client</span>
            </Link>
            <Link
              href="/campaigns"
              className="flex flex-col items-center gap-2 p-4 bg-raised hover:bg-surface-hover border border-line rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Icon name="campaigns" size={24} className="text-secondary" />
              <span className="text-sm font-medium text-secondary">New Campaign</span>
            </Link>
            <Link
              href="/templates"
              className="flex flex-col items-center gap-2 p-4 bg-raised hover:bg-surface-hover border border-line rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Icon name="templates" size={24} className="text-secondary" />
              <span className="text-sm font-medium text-secondary">Create Template</span>
            </Link>
            <Link
              href="/messages"
              className="flex flex-col items-center gap-2 p-4 bg-raised hover:bg-surface-hover border border-line rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Icon name="messages" size={24} className="text-secondary" />
              <span className="text-sm font-medium text-secondary">Send Message</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}