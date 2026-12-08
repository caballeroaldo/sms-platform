'use client';

/**
 * Clients Page
 * List and manage SMS clients
 */

import { ConsentManager } from '@/lib/components/ConsentManager';
import { clientSmsStatus } from '@/lib/consent';
import { Icon } from '@/lib/components/ui/Icon';
import { useState, useRef } from 'react';
import Link from 'next/link';
import { useClients, useDebounce, useCreateClient, useUpdateClient, useDeleteClient, useImportClients } from '@/lib/hooks/useApi';
import { LoadingScreen, StatusBadge } from '@/lib/components/ui';
import { useRequireAuth } from '@/lib/components/ProtectedRoute';
import { Modal } from '@/lib/components/Modal';
import { ClientForm } from '@/lib/components/ClientForm';
import { ConfirmDialog } from '@/lib/components/ConfirmDialog';
import type { Client, CreateClientInput, ImportClientsResult } from '@/lib/types';

export default function ClientsPage() {
  // Protect this route - redirect to login if not authenticated
  useRequireAuth();

  const [search, setSearch] = useState('');
  const [showOptedOut, setShowOptedOut] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [consentClient, setConsentClient] = useState<Client | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [deleteClientId, setDeleteClientId] = useState<string | null>(null);
  const [deleteClientName, setDeleteClientName] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportClientsResult | null>(null);

  // Hidden file input — the "Import CSV" button proxies the click so we don't
  // need a styled native file picker in the header.
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Debounce search to avoid excessive API calls (300ms delay)
  const debouncedSearch = useDebounce(search, 300);

  // Get data from query
  const { data, isLoading, error, refetch } = useClients({
    search: debouncedSearch || undefined,
    optedOut: showOptedOut ? undefined : false,
  });

  // Mutations
  const createClient = useCreateClient({
    onSuccess: () => {
      setIsAddModalOpen(false);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error || 'Failed to create client');
    },
  });

  const updateClient = useUpdateClient({
    onSuccess: () => {
      setIsEditModalOpen(false);
      setSelectedClient(null);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error || 'Failed to update client');
    },
  });

  const deleteClient = useDeleteClient({
    onSuccess: () => {
      setDeleteClientId(null);
      setDeleteClientName('');
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error || 'Failed to delete client');
    },
  });

  const importClients = useImportClients({
    onSuccess: (result) => {
      setImportResult(result);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error || 'Failed to import CSV');
    },
  });

  // Only use API data - no mock fallback
  const clients = data?.clients || [];

  // Handlers
  const handleAddClick = () => {
    setIsAddModalOpen(true);
    setErrorMessage(null);
  };

  const handleEditClick = (client: Client) => {
    setSelectedClient(client);
    setIsEditModalOpen(true);
    setErrorMessage(null);
  };

  const handleDeleteClick = (client: Client) => {
    setDeleteClientId(client.id);
    setDeleteClientName(`${client.firstName} ${client.lastName}`.trim() || 'this client');
    setErrorMessage(null);
  };

  const handleAddSubmit = (input: CreateClientInput) => {
    createClient.mutate(input);
  };

  const handleEditSubmit = (input: CreateClientInput) => {
    if (selectedClient) {
      updateClient.mutate({ id: selectedClient.id, data: input });
    }
  };

  const handleDeleteConfirm = () => {
    if (deleteClientId) {
      deleteClient.mutate(deleteClientId);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteClientId(null);
    setDeleteClientName('');
  };

  const handleImportClick = () => {
    setImportResult(null);
    setErrorMessage(null);
    fileInputRef.current?.click();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input value so selecting the SAME file twice fires onChange
    // again (otherwise the second pick is a no-op).
    e.target.value = '';
    if (!file) return;
    importClients.mutate(file);
  };

  // Log error for debugging
  if (error) {
    console.error('Clients fetch error:', error);
  }

  return (
    <div className="app-theme p-6 max-w-7xl mx-auto">
      {/* Page Header - Dark theme matching navigation */}
      <div className="mb-6 pb-6 border-b border-line-strong flex justify-between">
        <div>
          <h1 className="text-2xl font-bold text-primary">Clients</h1>
          <p className="text-secondary mt-1">Manage your SMS recipients and contacts</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileSelected}
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
          />
          <button
            onClick={handleImportClick}
            disabled={importClients.isPending}
            className="bg-surface-hover text-primary px-3 py-1.5 rounded-lg hover:bg-surface-active transition-colors flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Import clients from a CSV report"
          >
            <Icon name="upload" size={16} className="w-4 h-4" />
            {importClients.isPending ? 'Importing…' : 'Import CSV'}
          </button>
          <button
            onClick={handleAddClick}
            className="bg-action text-action-foreground px-3 py-1.5 rounded-lg hover:bg-action-hover transition-colors flex items-center gap-1"
          >
            <Icon name="plus" size={16} className="w-4 h-4" />
            Add Client
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4 mb-4">
          <div className="flex justify-between items-center">
            <p className="text-sm">{errorMessage}</p>
            <button
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="text-danger hover:text-danger-hover"
            >
              <Icon name="x" size={16} className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Import Result Banner */}
      {importResult && (
        <div className="bg-success-soft border border-success-line text-success rounded-lg p-4 mb-4">
          <div className="flex justify-between items-start gap-4">
            <div className="text-sm space-y-1 flex-1">
              <p className="font-semibold">
                Import complete{importResult.asOf ? ` (report as of ${importResult.asOf})` : ''}
              </p>
              <p>
                Created <span className="font-medium">{importResult.created}</span>
                {' · '}
                Updated <span className="font-medium">{importResult.existing}</span>
                {' · '}
                Skipped <span className="font-medium">{importResult.skipped.length}</span>
                {importResult.errors.length > 0 && (
                  <>
                    {' · '}
                    Errors <span className="font-medium text-danger">{importResult.errors.length}</span>
                  </>
                )}
                {' · '}
                {importResult.totalRows} rows read
              </p>
              {importResult.skipped.length > 0 && (
                <details className="text-xs text-secondary">
                  <summary className="cursor-pointer hover:text-secondary">
                    View {importResult.skipped.length} skipped row{importResult.skipped.length === 1 ? '' : 's'}
                  </summary>
                  <ul className="mt-1 space-y-0.5 ml-2">
                    {importResult.skipped.slice(0, 50).map((s) => (
                      <li key={s.lineNumber}>
                        Line {s.lineNumber}
                        {s.firstName || s.lastName || s.phone ? ` — ${[s.firstName, s.lastName].filter(Boolean).join(' ')}${s.phone ? ` (${s.phone})` : ''}` : ''}
                        : {s.reason}
                      </li>
                    ))}
                    {importResult.skipped.length > 50 && (
                      <li className="italic">…and {importResult.skipped.length - 50} more</li>
                    )}
                  </ul>
                </details>
              )}
              {importResult.errors.length > 0 && (
                <details className="text-xs text-danger">
                  <summary className="cursor-pointer hover:text-danger-hover">
                    View {importResult.errors.length} error{importResult.errors.length === 1 ? '' : 's'}
                  </summary>
                  <ul className="mt-1 space-y-0.5 ml-2">
                    {importResult.errors.map((e) => (
                      <li key={e.lineNumber}>
                        Line {e.lineNumber}{e.phone ? ` (${e.phone})` : ''}: {e.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <button
              onClick={() => setImportResult(null)}
              aria-label="Dismiss import summary"
              className="text-success hover:text-success-hover shrink-0"
            >
              <Icon name="x" size={16} className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-surface rounded-xl shadow-sm border border-line p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="Search clients..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-4 py-2 border border-line-strong rounded-lg focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showOptedOut}
              onChange={(e) => setShowOptedOut(e.target.checked)}
              className="w-4 h-4 rounded border-line-strong text-cyan focus:ring-focus"
            />
            <span className="text-sm text-secondary">Show opted-out</span>
          </label>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && <LoadingScreen message="Loading clients..." />}

      {/* Error State */}
      {error && !isLoading && (
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4">
          <p className="font-semibold">Failed to load clients</p>
          <p className="text-sm mt-1">{String(error)}</p>
          <button
            onClick={() => refetch()}
            className="mt-2 text-sm text-cyan hover:text-cyan-hover"
          >
            Click to reload
          </button>
        </div>
      )}

      {/* Clients Table */}
      {!isLoading && !error && (
        <div className="bg-surface rounded-xl shadow-sm border border-line overflow-hidden">
          <table className="w-full">
            <thead className="bg-raised/50 border-b border-line">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">
                  Phone
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">
                  SMS status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {clients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted">
                    No clients found
                  </td>
                </tr>
              ) : (
                clients.map((client) => (
                  <tr key={client.id} className="hover:bg-raised">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-surface-hover rounded-full flex items-center justify-center text-secondary font-medium">
                          {client.firstName?.[0]}{client.lastName?.[0]}
                        </div>
                        <div>
                          <p className="font-medium text-primary">
                            {client.firstName} {client.lastName}
                          </p>
                          {client.notes && (
                            <p className="text-xs text-muted truncate max-w-[200px]">
                              {client.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-secondary">{client.phone}</td>
                    <td className="px-6 py-4 text-sm text-secondary">
                      {client.email || '—'}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge
                        status={clientSmsStatus(client)}
                        size="sm"
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <button onClick={() => setConsentClient(client)} title="Manage consent" aria-label={`Manage consent for ${client.firstName} ${client.lastName}`} className="p-1.5 rounded-md text-secondary hover:bg-surface-hover hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"><Icon name="shield" size={16} /></button>
                        <Link
                          href={`/messages?client=${client.id}`}
                          title="Message client" aria-label="Message client"
                          className="inline-flex p-1.5 rounded-md text-secondary hover:bg-surface-hover hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
                        >
                          <Icon name="messages" size={16} className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleEditClick(client)}
                          title="Edit client" aria-label="Edit client"
                          className="p-1.5 rounded-md enabled:hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed text-accent enabled:hover:text-accent-hover"
                        >
                          <Icon name="edit" size={16} className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteClick(client)}
                          title="Delete client" aria-label="Delete client"
                          className="p-1.5 rounded-md enabled:hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed text-danger enabled:hover:text-danger-hover"
                        >
                          <Icon name="trash" size={16} className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Pagination info */}
          {data?.pagination && (
            <div className="px-6 py-4 border-t border-line text-sm text-secondary">
              Showing {clients.length} of {data.pagination.total} clients
            </div>
          )}
        </div>
      )}

      {/* Add Client Modal */}
      {consentClient && <ConsentManager key={consentClient.id} client={consentClient} onClose={() => setConsentClient(null)} />}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add New Client"
        size="md"
      >
        <ClientForm
          onSubmit={handleAddSubmit}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={createClient.isPending}
        />
      </Modal>

      {/* Edit Client Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedClient(null);
        }}
        title="Edit Client"
        size="md"
      >
        <ClientForm
          client={selectedClient}
          onSubmit={handleEditSubmit}
          onCancel={() => {
            setIsEditModalOpen(false);
            setSelectedClient(null);
          }}
          isLoading={updateClient.isPending}
        />
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!deleteClientId}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        title="Delete Client"
        message={`Are you sure you want to opt-out ${deleteClientName}? They will no longer receive SMS messages.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deleteClient.isPending}
      />
    </div>
  );
}