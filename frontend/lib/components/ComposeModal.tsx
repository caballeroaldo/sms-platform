'use client';

/** Multi-recipient composer. Only clients with recorded permission for the
 * chosen purpose can be selected. The backend checks permission again before
 * queueing and dispatch; local mode never sends or queues SMS. */

import { consentFields, consentLabels, type ConsentType, hasSmsPermission } from '@/lib/consent';
import { useState } from 'react';
import { useClients, useSendMessage } from '@/lib/hooks/useApi';

interface ComposeModalProps {
  onClose: () => void;
}

export function ComposeModal({ onClose }: ComposeModalProps) {
  const [purpose, setPurpose] = useState<ConsentType>('SMS');
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [messageContent, setMessageContent] = useState('');

  // Opted-in clients only (optedOut:false). limit:100 covers the book so far;
  // the old page used the same bound.
  const { data: clientsData } = useClients({ limit: 100, optedOut: false });

  const sendMessage = useSendMessage({
    onSuccess: () => {
      onClose();
      setSelectedClients([]);
      setMessageContent('');
    },
    onError: (error) => {
      // The form stays mounted on error so the user sees the failure state and
      // can retry / adjust. Surface the server error via the button label.
      console.error('Compose send failed:', error);
    },
  });

  const handleSend = () => {
    if (selectedClients.length === 0 || !messageContent.trim()) return;
    sendMessage.mutate({ clientIds: selectedClients, content: messageContent, consentType: purpose });
  };

  return (
    <div className="app-theme fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-auto">
        <div className="p-6 border-b border-line">
          <h2 className="text-xl font-semibold text-primary">Compose Message</h2>
        </div>
        <div className="p-6 space-y-4">
          {sendMessage.error && <p role="alert" className="text-sm text-danger">{sendMessage.error.message}</p>}
          <p className="text-xs text-muted">Recipients need recorded SMS permission and permission for the selected purpose. Delivery failures appear in notifications.</p>
          <label className="block text-sm text-secondary">Message purpose<select value={purpose} onChange={event => { setPurpose(event.target.value as ConsentType); setSelectedClients([]); }} className="mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2">{(Object.keys(consentLabels) as ConsentType[]).map(type => <option key={type} value={type}>{consentLabels[type]}</option>)}</select></label>
          {clientsData?.clients && (
            <div>
              <label className="block text-sm font-medium text-secondary mb-2">
                Select Recipients with SMS permission
              </label>
              <div className="max-h-40 overflow-auto border border-line-strong rounded-lg p-2 space-y-1 text-secondary placeholder:text-muted">
                {clientsData.clients
                  .filter(client => hasSmsPermission(client) && client[consentFields[purpose]] === 'GRANTED')
                  .map((client) => (
                    <label
                      key={client.id}
                      className="flex items-center gap-2 p-2 hover:bg-raised rounded cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedClients.includes(client.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedClients([...selectedClients, client.id]);
                          } else {
                            setSelectedClients(selectedClients.filter((id) => id !== client.id));
                          }
                        }}
                        className="w-4 h-4 rounded border-line-strong text-accent focus:ring-focus"
                      />
                      <span className="text-sm">
                        {client.firstName} {client.lastName} - {client.phone}
                      </span>
                    </label>
                  ))}
              </div>
              <p className="text-xs text-muted mt-1">If a client is missing, record permission on the Clients page.</p>
              <p className="text-xs text-muted mt-1">
                {selectedClients.length} recipient(s) selected
              </p>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-secondary mb-2">
              Message Content
            </label>
            <textarea
              value={messageContent}
              onChange={(e) => setMessageContent(e.target.value)}
              placeholder="Type your message..."
              rows={6}
              className="w-full px-4 py-2 border border-line-strong rounded-lg text-secondary placeholder:text-muted focus:ring-2 focus:ring-focus focus:border-focus resize-none"
            />
            <p className="text-xs text-muted mt-1">
              {messageContent.length} characters
            </p>
          </div>
        </div>
        <div className="p-6 border-t border-line flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-secondary hover:bg-surface-hover rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSend}
            disabled={
              selectedClients.length === 0 ||
              !messageContent.trim() ||
              sendMessage.isPending
            }
            className="bg-action text-action-foreground px-4 py-2 rounded-lg hover:bg-action-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {sendMessage.isPending ? 'Sending...' : 'Send Message'}
          </button>
        </div>
      </div>
    </div>
  );
}
