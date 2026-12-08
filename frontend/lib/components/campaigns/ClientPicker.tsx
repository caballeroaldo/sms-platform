'use client';

/**
 * ClientPicker
 *
 * Multi-select control that searches opted-in clients and lets the user
 * pick a finite set for a campaign's MANUAL audience. Shows search box,
 * results with checkboxes, and a "x selected" pill.
 *
 * Opted-out clients are filtered server-side; selected IDs that turn out
 * to be opted-out are surfaced below the picker as warnings.
 */

import { hasSmsPermission } from '@/lib/consent';
import { Icon } from '@/lib/components/ui/Icon';
import { useMemo, useState } from 'react';
import { useClients, useDebounce } from '@/lib/hooks/useApi';
import { Spinner } from '@/lib/components/ui';

interface ClientPickerProps {
  consentType?: 'SMS' | 'MARKETING';
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

export function ClientPicker({ selectedIds, onChange, consentType = 'SMS' }: ClientPickerProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading } = useClients({
    search: debouncedSearch || undefined,
    optedOut: false,
    limit: 50,
  });

  const clients = useMemo(() => data?.clients ?? [], [data?.clients]);

  const eligible = (client: (typeof clients)[number]) => hasSmsPermission(client) && (consentType !== 'MARKETING' || client.marketingConsentStatus === 'GRANTED');
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  // Selected clients we know about — for warning when the server returns an opted-out entry.
  // We don't pre-load all clients (would be wasteful); the warning surfaces only as a hint
  // when the selected client IS in the current results list with an optedOut value.
  const optedOutInSelection = useMemo(
    () => clients.filter((c) => (!hasSmsPermission(c) || (consentType === 'MARKETING' && c.marketingConsentStatus !== 'GRANTED')) && selectedSet.has(c.id)),
    [clients, selectedSet, consentType]
  );

  const handleToggle = (id: string) => {
    const next = new Set(selectedSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(Array.from(next));
  };

  const handleRemoveSelected = (id: string) => {
    onChange(selectedIds.filter((x) => x !== id));
  };

  return (
    <div className="space-y-3">
      {/* Selected chips (driven only by selectedIds, not the search filter) */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-secondary">
            Selected ({selectedIds.length}):
         </span>
          {selectedIds.map((id) => {
            // Try to find this client in the current results; fall back to id if not visible.
            const client = clients.find((c) => c.id === id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 px-2 py-1 bg-raised text-secondary text-xs rounded font-mono"
              >
                {client ? `${client.firstName} ${client.lastName}` : id}
                <button
                  type="button"
                  onClick={() => handleRemoveSelected(id)}
                  className="ml-1 text-muted hover:text-primary"
                  aria-label={`Remove ${client?.firstName ?? id}`}
                >
                  <Icon name="x" size={16} />
               </button>
             </span>
            );
          })}
       </div>
      )}

      {/* Search input */}
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search clients by name, phone, or email..."
        className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted text-sm"
      />

      {/* Results */}
      <div className="border border-line rounded-lg max-h-64 overflow-y-auto bg-surface">
        {isLoading ? (
          <div className="flex items-center justify-center p-6">
            <Spinner size="sm" />
            <span className="ml-2 text-sm text-muted">Loading clients</span>
         </div>
        ) : clients.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted">
            No clients match your search.
         </div>
        ) : (
          <ul className="divide-y divide-line">
            {clients.map((client) => {
              const checked = selectedSet.has(client.id);
              return (
                <li key={client.id}>
                  <label
                    className={`flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-raised ${
                      checked ? 'bg-accent-soft' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!eligible(client)}
                      onChange={() => handleToggle(client.id)}
                      className="w-4 h-4 rounded border-line-strong text-secondary placeholder:text-muted focus:ring-focus"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-primary truncate">
                        {client.firstName} {client.lastName}
                     </span>
                      {!eligible(client) && <span className="block text-xs text-warning">Required permission not recorded</span>}
                      <span className="block text-xs text-muted truncate">
                        {client.phone}
                        {client.email ? ` · ${client.email}` : ''}
                     </span>
                   </span>
                 </label>
               </li>
              );
            })}
         </ul>
        )}
     </div>

      {/* Warning if any selected client is opted out (only surfaces when that client happens to be in the visible results; out-of-view opted-out clients are filtered server-side at /send time) */}
      {optedOutInSelection.length > 0 && (
        <div className="bg-warning-soft border border-warning-line text-warning rounded-lg px-3 py-2 text-xs">
          Warning: {optedOutInSelection.length} selected client
          {optedOutInSelection.length === 1 ? '' : 's'} {optedOutInSelection.length === 1 ? 'has' : 'have'} opted out and will be excluded when the campaign is sent.
       </div>
      )}
   </div>
  );
}

