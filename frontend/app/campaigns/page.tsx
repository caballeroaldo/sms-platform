'use client';

/**
 * Campaigns Page
 *
 * CRUD for SMS campaigns. Backend already exposes
 *   POST   /campaigns
 *   GET    /campaigns/:id
 *   PUT    /campaigns/:id
 *   DELETE /campaigns/:id
 * (plus /:id/send, not wired in this view).
 *
 * Per backend contract:
 *   - Editing is rejected on RUNNING / COMPLETED campaigns ("Cannot update…")
 *   - Deletion is rejected on RUNNING campaigns ("Cancel the campaign first")
 *   - MANUAL audience must include at least one recipient id
 */

import { Icon } from '@/lib/components/ui/Icon';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState } from 'react';
import {
  useCampaigns,
  useCreateCampaign,
  useUpdateCampaign,
  useDeleteCampaign,
  useSendCampaign,
} from '@/lib/hooks/useApi';
import { LoadingScreen, StatusBadge } from '@/lib/components/ui';
import { useRequireAuth } from '@/lib/components/ProtectedRoute';
import { Modal } from '@/lib/components/Modal';
import { CampaignForm } from '@/lib/components/campaigns/CampaignForm';
import { SendCampaignModal } from '@/lib/components/campaigns/SendCampaignModal';
import { ConfirmDialog } from '@/lib/components/ConfirmDialog';
import type { Campaign, CreateCampaignInput, AudienceType } from '@/lib/types';

const AUDIENCE_LABELS: Record<AudienceType, string> = {
  ALL: 'All opted-in clients',
  PREV_YEAR_ACTIVE: 'Previous tax year active',
  MANUAL: 'Manual selection',
};

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'RUNNING', label: 'Running' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const AUDIENCE_FILTER_OPTIONS = [
  { value: '', label: 'All Audiences' },
  ...(Object.entries(AUDIENCE_LABELS) as [AudienceType, string][]).map(([value, label]) => ({ value, label })),
];

export default function CampaignsPage() {
  useRequireAuth();

  // Status filter (backend)
  const [statusFilter, setStatusFilter] = useState<string>('');
  // Audience filter (client-side — keeping it local to the page for now)
  const [audienceFilter, setAudienceFilter] = useState<string>('');

  // Modal / selection state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [deleteCampaignId, setDeleteCampaignId] = useState<string | null>(null);
  const [sendCampaign, setSendCampaign] = useState<Campaign | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const cache = useQueryClient();
  const cancel = useMutation({ mutationFn: async (id: string) => {
    const response = await api.cancelCampaign(id);
    if (!response.success) throw new Error(response.error);
  }, onSuccess: () => { void cache.invalidateQueries({ queryKey: ['campaigns'] }); setSuccessMessage('Campaign cancelled. Messages already submitted cannot be recalled.'); }, onError: error => setErrorMessage(error.message) });
  // Data
  const { data, isLoading, error } = useCampaigns({
    status: statusFilter || undefined,
  });
  const allCampaigns = (data?.campaigns ?? []) as Campaign[];
  const campaigns = audienceFilter
    ? allCampaigns.filter((c) => c.audience === audienceFilter)
    : allCampaigns;

  // Mutations
  const createCampaign = useCreateCampaign({
    onSuccess: () => {
      setIsAddModalOpen(false);
      setErrorMessage(null);
    },
    onError: (err) => setErrorMessage(err || 'Failed to create campaign'),
  });

  const updateCampaign = useUpdateCampaign({
    onSuccess: () => {
      setIsEditModalOpen(false);
      setSelectedCampaign(null);
      setErrorMessage(null);
    },
    onError: (err) => setErrorMessage(err || 'Failed to update campaign'),
  });

  const deleteCampaign = useDeleteCampaign({
    onSuccess: () => {
      setDeleteCampaignId(null);
      setErrorMessage(null);
    },
    onError: (err) => setErrorMessage(err || 'Failed to delete campaign'),
  });

  const sendCampaignMutation = useSendCampaign({
    onSuccess: (result) => {
      setSendCampaign(null);
      setErrorMessage(null);
      setSuccessMessage(
        `Queued ${result.recipientCount.toLocaleString()} message${result.recipientCount === 1 ? '' : 's'} for "${sendCampaign?.name ?? 'campaign'}".`
      );
    },
    onError: (err) => {
      // Modal closes; the page-level banner surfaces the backend's specific 400
      // (e.g. "No opted-in clients filed taxes in the prior calendar year").
      setSendCampaign(null);
      setErrorMessage(err || 'Failed to send campaign');
    },
  });

  // Handlers
  const handleAddClick = () => {
    setIsAddModalOpen(true);
    setErrorMessage(null);
  };

  const handleEditClick = (campaign: Campaign) => {
    setSelectedCampaign(campaign);
    setIsEditModalOpen(true);
    setErrorMessage(null);
  };

  const handleDeleteClick = (campaign: Campaign) => {
    setDeleteCampaignId(campaign.id);
    setErrorMessage(null);
  };

  const handleAddSubmit = (input: CreateCampaignInput) => {
    createCampaign.mutate(input);
  };

  const handleEditSubmit = (input: CreateCampaignInput) => {
    if (selectedCampaign) {
      updateCampaign.mutate({ id: selectedCampaign.id, data: input });
    }
  };

  const handleDeleteConfirm = () => {
    if (deleteCampaignId) {
      deleteCampaign.mutate(deleteCampaignId);
    }
  };

  const handleSendClick = (campaign: Campaign) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setSendCampaign(campaign);
  };

  const handleSendConfirm = () => {
    if (sendCampaign) {
      sendCampaignMutation.mutate(sendCampaign.id);
    }
  };

  const handleSendCancel = () => {
    setSendCampaign(null);
  };

  if (error) {
    console.error('Campaigns fetch error:', error);
  }

  // Per-status gating helpers
  const canEdit = (c: Campaign) => c.status === 'DRAFT' || c.status === 'SCHEDULED';
  const canDelete = (c: Campaign) => c.status !== 'RUNNING';
  // Sending is allowed whenever the campaign is not already running. COMPLETED
  // / CANCELLED re-sends are permitted by /:id/send (only RUNNING is rejected).
  const canSend = (c: Campaign) => ['DRAFT', 'SCHEDULED'].includes(c.status);

  return (
    <div className="app-theme p-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="mb-6 pb-6 border-b border-line-strong flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-primary">Campaigns</h1>
          <p className="text-secondary mt-1">Manage your SMS marketing campaigns</p>
      </div>
        <button
          onClick={handleAddClick}
          className="bg-action text-action-foreground px-3 py-1.5 rounded-lg hover:bg-action-hover transition-colors flex items-center gap-1"
        >
          <Icon name="plus" size={16} /> New Campaign
      </button>
    </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4 mb-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <p className="font-semibold">Something went wrong</p>
              <p className="text-sm mt-1">{errorMessage}</p>
          </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-danger hover:text-danger-hover text-xl leading-none"
              aria-label="Dismiss"
            >
              <Icon name="x" size={16} />
          </button>
        </div>
      </div>
      )}

      {/* Success Banner (after send) */}
      {successMessage && (
        <div className="bg-success-soft border border-success-line text-success rounded-lg p-4 mb-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <p className="font-semibold">Campaign sent</p>
              <p className="text-sm mt-1">{successMessage}</p>
           </div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-success hover:text-success-hover text-xl leading-none"
              aria-label="Dismiss"
            >
              <Icon name="x" size={16} />
           </button>
         </div>
       </div>
      )}

      {/* Filters */}
      <div className="bg-surface rounded-xl shadow-sm border border-line p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-line-strong rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-secondary bg-surface"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
            </option>
            ))}
        </select>
          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            className="px-4 py-2 border border-line-strong rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-secondary bg-surface"
          >
            {AUDIENCE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
            </option>
            ))}
        </select>
      </div>
    </div>

      {/* Loading */}
      {isLoading && <LoadingScreen message="Loading campaigns..." />}

      {/* Fetch Error */}
      {error && !isLoading && (
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4">
          <p className="font-semibold">Failed to load campaigns</p>
          <p className="text-sm mt-1">{String(error)}</p>
      </div>
      )}

      {/* Campaign Grid */}
      {!isLoading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {campaigns.length === 0 ? (
            <div className="col-span-full bg-surface rounded-xl shadow-sm border border-line p-12 text-center">
              <p className="text-muted">No campaigns found</p>
          </div>
          ) : (
            campaigns.map((campaign) => (
              <div
                key={campaign.id}
                className="bg-surface rounded-xl shadow-sm border border-line overflow-hidden hover:shadow-md transition-shadow flex flex-col"
              >
                <div className="p-6 flex-1">
                  <div className="flex items-start justify-between mb-4">
                    <h3 className="text-lg font-semibold text-primary">
                      {campaign.name}
                  </h3>
                    <StatusBadge status={campaign.status} />
                </div>
                  {campaign.description && (
                    <p className="text-sm text-secondary mb-4 line-clamp-2">
                      {campaign.description}
                </p>
                  )}
                  <div className="space-y-2">
                    {campaign.template && (
                      <div className="flex items-center gap-2 text-sm text-muted">
                        <Icon name="templates" size={16} />
                        <span>{campaign.template.name}</span>
                    </div>
                    )}
                    <div className="flex items-center gap-2 text-sm text-muted">
                      <Icon name="clients" size={16} />
                      <span>{AUDIENCE_LABELS[campaign.audience]}</span>
                      {campaign.audience === 'MANUAL' && (
                        <span className="text-xs text-muted">
                          ({campaign.manualRecipientIds.length} selected)
                      </span>
                      )}
                  </div>
                    {campaign.scheduleTime && (
                      <div className="flex items-center gap-2 text-sm text-muted">
                        <Icon name="calendar" size={16} />
                        <span>
                          {new Date(campaign.scheduleTime).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                      </span>
                    </div>
                    )}
                    {campaign.recurrence && campaign.recurrence !== 'NONE' && (
                      <div className="flex items-center gap-2 text-sm text-muted">
                        <Icon name="repeat" size={16} />
                        <span>{campaign.recurrence}</span>
                    </div>
                    )}
                </div>
              </div>

                {/* Stats / Actions footer */}
                <div className="px-4 py-4 bg-raised/50 border-t border-line flex items-center justify-between gap-3 overflow-x-auto">
                  {campaign.stats ? (
                    <div className="flex shrink-0 gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-success">
                        <Icon name="check-check" size={16} label="Delivered" /> {campaign.stats.DELIVERED || 0}
                     </span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-purple">
                        <Icon name="check" size={16} label="Sent" /> {campaign.stats.SENT || 0}
                     </span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-danger">
                        <Icon name="alert-circle" size={16} label="Failed" /> {campaign.stats.FAILED || 0}
                     </span>
                   </div>
                  ) : (
                    <span />
                  )}
                  <div className="flex shrink-0 items-center gap-1">
                    {['RUNNING', 'SCHEDULED'].includes(campaign.status) && (
                      <button
                        className="p-1.5 rounded-md text-danger enabled:hover:bg-surface-hover enabled:hover:text-danger-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed"
                        title="Cancel campaign"
                        aria-label="Cancel campaign"
                        disabled={cancel.isPending}
                        onClick={() => cancel.mutate(campaign.id)}
                      >
                        <Icon name="x" size={16} />
                      </button>
                    )}
                    <button
                      onClick={() => handleSendClick(campaign)}
                      disabled={!canSend(campaign)}
                      title={canSend(campaign) ? 'Send campaign' : 'Send campaign — unavailable for this status'}
                      aria-label="Send campaign"
                      className="p-1.5 rounded-md text-success enabled:hover:bg-surface-hover enabled:hover:text-success-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed"
                    >
                      <Icon name="campaigns" size={16} />
                </button>
                    <button
                      onClick={() => handleEditClick(campaign)}
                      disabled={!canEdit(campaign)}
                      title={canEdit(campaign) ? 'Edit campaign' : 'Edit campaign — unavailable for this status'}
                      aria-label="Edit campaign"
                      className="p-1.5 rounded-md text-accent enabled:hover:bg-surface-hover enabled:hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed"
                    >
                      <Icon name="edit" size={16} />
                  </button>
                    <button
                      onClick={() => handleDeleteClick(campaign)}
                      disabled={!canDelete(campaign)}
                      title={canDelete(campaign) ? 'Delete campaign' : 'Delete campaign — cancel the campaign first'}
                      aria-label="Delete campaign"
                      className="p-1.5 rounded-md text-danger enabled:hover:bg-surface-hover enabled:hover:text-danger-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed"
                    >
                      <Icon name="trash" size={16} />
                  </button>
                </div>
              </div>
            </div>
            ))
          )}
      </div>
      )}

      {/* Pagination (status filter only; no client-side pagination for audience filter) */}
      {!isLoading && !error && data?.pagination && data.pagination.pages > 1 && !audienceFilter && (
        <div className="mt-6 flex justify-center">
          <div className="text-sm text-secondary">
            Page {data.pagination.page} of {data.pagination.pages}
        </div>
      </div>
      )}

      {/* Add Campaign Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="New Campaign"
        size="lg"
      >
        <CampaignForm
          onSubmit={handleAddSubmit}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={createCampaign.isPending}
        />
    </Modal>

      {/* Edit Campaign Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedCampaign(null);
        }}
        title={selectedCampaign ? `Edit Campaign: ${selectedCampaign.name}` : 'Edit Campaign'}
        size="lg"
      >
        {selectedCampaign && (
          <CampaignForm
            campaign={selectedCampaign}
            onSubmit={handleEditSubmit}
            onCancel={() => {
              setIsEditModalOpen(false);
              setSelectedCampaign(null);
            }}
            isLoading={updateCampaign.isPending}
          />
        )}
    </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteCampaignId}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteCampaignId(null)}
        title="Delete Campaign"
        message={
          selectedCampaign && deleteCampaignId === selectedCampaign.id
            ? `Are you sure you want to delete "${selectedCampaign.name}"? This will also delete its messages and cannot be undone.`
            : 'Are you sure you want to delete this campaign? This cannot be undone.'
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deleteCampaign.isPending}
      />
      {/* Send Confirmation */}
      <SendCampaignModal key={sendCampaign?.id || 'none'}
        campaign={sendCampaign}
        isOpen={!!sendCampaign}
        onConfirm={handleSendConfirm}
        onCancel={handleSendCancel}
        isLoading={sendCampaignMutation.isPending}
      />      
  </div>
  );
}
