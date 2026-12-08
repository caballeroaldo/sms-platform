'use client';

/**
 * ConversationThread — the chat-style message thread for a single client.
 *
 * Mounted solely by the inbox right pane (app/messages/page.tsx): the left
 * pane is the navigation, so this component owns no back button. The legacy
 * /clients/[id]/conversation route now redirects to the inbox rather than
 * rendering this thread.
 *
 * Data:
 *   - useClient(clientId) for the header (avatar/name/phone/opted-out badge).
 *   - useConversation(clientId) — the MERGED outbound+inbound endpoint
 *     (GET /messages/client/:clientId). This replaces the old useMessages({
 *     clientId }) call, which returned outbound-only rows with no `direction`
 *     field, so inbound replies never rendered (the inbound bubble branch was
 *     dead code). The backend now normalizes inbound `body`→`content` and tags
 *     each row with `type`, so getMessageType routes inbound to the left bubble.
 *   - useSendMessage for the composer. Reads are safe in real-Twilio mode; the
 *     send fires POST /messages/send-now and surfaces a Twilio failure via
 *     onError (pre-existing app hazard, not introduced here).
 *
 * Height contract: the parent sizes the height; this root is `flex flex-col
 * flex-1 min-h-0` so the messages area scrolls and the composer stays pinned.
 */

import { hasSmsPermission } from '@/lib/consent';
import { Icon } from '@/lib/components/ui/Icon';
import { useState, useRef, useEffect } from 'react';
import { useClient, useConversation, useSendMessage } from '@/lib/hooks/useApi';
import { LoadingScreen } from '@/lib/components/ui';
import type { ConversationMessage } from '@/lib/types';

interface ConversationThreadProps {
  clientId: string;
}

// ===========================================
// Pure helpers (moved out of the old conversation page; reused by the inbox thread)
// ===========================================

/** Determine which side a message renders on. Backend sets `type` on every row;
 *  `direction` is the legacy/defensive fallback. Defaults to outbound. */
function getMessageType(msg: ConversationMessage): 'outbound' | 'inbound' {
  return msg.type ?? (msg.direction ?? 'outbound');
}

/** Format a timestamp into a short time (today) or date+time (older) label. */
function formatTime(dateStr: string | null): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Group an already-chronological message list into per-date buckets. */
function groupMessagesByDate(msgs: ConversationMessage[]): { date: string; messages: ConversationMessage[] }[] {
  const groups: { date: string; messages: ConversationMessage[] }[] = [];
  let currentDate = '';

  msgs.forEach((msg) => {
    const msgDate = new Date(msg.createdAt).toDateString();
    if (msgDate !== currentDate) {
      currentDate = msgDate;
      groups.push({ date: msgDate, messages: [msg] });
    } else {
      groups[groups.length - 1].messages.push(msg);
    }
  });

  return groups;
}

/** Humanize a date bucket header: Today / Yesterday / <weekday, month day>. */
function formatDateHeader(dateStr: string): string {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export function ConversationThread({ clientId }: ConversationThreadProps) {

  // Fetch client details for the header.
  const { data: client, isLoading: clientLoading, error: clientError } = useClient(clientId);

  // Merged outbound+inbound thread (fixes the inbound-replies bug).
  const { data: conversationData, isLoading: messagesLoading, error: messagesError } = useConversation(clientId);

  // Send message mutation. useSendMessage.onSuccess already invalidates
  // ['conversations'] + ['conversation'] (this thread), so the thread + inbox
  // left column refresh on a successful send.
  const sendMessage = useSendMessage({
    onSuccess: () => {
      setMessageText('');
    },
    onError: (error) => {
      console.error('Failed to send message:', error);
    },
  });

  const [messageText, setMessageText] = useState('');
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  if (clientError) console.error('Client fetch error:', clientError);
  if (messagesError) console.error('Messages fetch error:', messagesError);

  // The merged thread is a flat array (oldest→newest from the backend); sort
  // defensively in case ordering differs, then group by date for rendering.
  const allMessages = conversationData ?? [];
  const messages = [...allMessages].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  // Auto-scroll to bottom when messages arrive or the selected client changes.
  useEffect(() => {
    const container = messagesContainerRef.current;
    container?.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, [messages.length, clientId]);

  const handleSend = () => {
    if (!messageText.trim() || !client || !hasSmsPermission(client)) return;
    sendMessage.mutate({ clientIds: [client.id], content: messageText.trim() });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (clientLoading || messagesLoading) {
    return <LoadingScreen message="Loading conversation..." />;
  }

  if (!client) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4">
          <p className="font-semibold">Client not found.</p>
          <p className="text-sm mt-1">Client ID: {clientId}</p>
          {clientError && (
            <p className="text-sm mt-2 text-danger">Error: {String(clientError)}</p>
          )}
        </div>
      </div>
    );
  }

  const messageGroups = groupMessagesByDate(messages);

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 items-center gap-4 p-4 bg-surface border-b border-line shadow-sm">
        <div className="flex items-center gap-3 flex-1">
          <div className="w-10 h-10 bg-surface-hover rounded-full flex items-center justify-center text-secondary font-semibold">
            {client.firstName[0]}{client.lastName[0]}
          </div>
          <div>
            <h1 className="font-semibold text-primary">
              {client.firstName} {client.lastName}
            </h1>
            <p className="text-sm text-muted">{client.phone}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-secondary">{client.optedOut ? 'SMS opted out' : hasSmsPermission(client) ? 'SMS enabled' : 'SMS consent needed'}</span>
        </div>
      </div>

      {sendMessage.error && <p role="alert" className="p-3 text-sm text-danger">{sendMessage.error.message}</p>}
      {/* Messages Area */}
      <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto bg-field">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted">
            <div className="text-center">
              <div className="mb-2"><Icon name="messages" size={40} /></div>
              <p>No messages yet</p>
              <p className="text-sm mt-1">Start the conversation by sending a message below</p>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {messageGroups.map((group) => (
              <div key={group.date}>
                {/* Date Separator */}
                <div className="flex justify-center my-4">
                  <span className="bg-surface-hover/80 text-secondary text-xs px-3 py-1 rounded-full">
                    {formatDateHeader(group.date)}
                  </span>
                </div>

                {/* Messages for this date */}
                <div className="space-y-2">
                  {group.messages.map((msg) => {
                    const isOutbound = getMessageType(msg) === 'outbound';
                    const showAvatar = !isOutbound;

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className={`flex gap-2 max-w-[80%] ${isOutbound ? 'flex-row-reverse' : ''}`}>
                          {/* Avatar for inbound messages */}
                          <div className="flex-shrink-0">
                            {showAvatar && (
                              <div className="w-8 h-8 bg-action rounded-full flex items-center justify-center text-action-foreground text-sm font-medium">
                                {client.firstName[0]}{client.lastName[0]}
                              </div>
                            )}
                          </div>

                          {/* Message Bubble */}
                          <div className="flex flex-col gap-0.5">
                            <div
                              className={`px-4 py-2 rounded-2xl ${
                                isOutbound
                                  ? 'bg-accent-soft text-accent border border-accent-line rounded-br-md'
                                  : msg.status === 'FAILED'
                                  ? 'bg-danger-soft text-danger rounded-bl-md border border-danger-line'
                                  : 'bg-surface text-secondary rounded-bl-md border border-line'
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                            </div>

                            {/* Message meta */}
                            <div className={`flex items-center gap-2 text-xs text-muted ${isOutbound ? 'justify-end' : ''}`}>
                              <span>{formatTime(msg.createdAt)}</span>
                              {isOutbound && (
                                <span className="flex items-center">
                                  <Icon
                                    name={msg.status === 'DELIVERED' ? 'check-check' : msg.status === 'FAILED' ? 'alert-circle' : msg.status === 'SENT' ? 'check' : 'clock'}
                                    size={14}
                                    label={msg.status || 'Pending'}
                                    className={msg.status === 'FAILED' ? 'text-danger' : msg.status === 'DELIVERED' ? 'text-accent' : ''}
                                  />
                                </span>
                              )}
                              {!isOutbound && msg.status === 'FAILED' && (
                                <span className="text-danger">Failed</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="shrink-0 p-4 bg-surface border-t border-line">
        <div className="flex items-end gap-3">
          <div className="flex-1 relative">
            <textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              rows={1}
              className="w-full px-4 py-3 border border-line-strong rounded-2xl resize-none focus:ring-2 focus:ring-focus focus:border-focus focus:outline-none text-secondary placeholder:text-muted"
              style={{ minHeight: '48px', maxHeight: '120px' }}
            />
          </div>

          <button
            onClick={handleSend}
            disabled={!messageText.trim() || sendMessage.isPending || !hasSmsPermission(client)}
            className={`p-3 rounded-full transition-colors ${
              !hasSmsPermission(client)
                ? 'bg-surface-hover text-muted cursor-not-allowed'
                : messageText.trim()
                ? 'bg-action text-action-foreground hover:bg-action-hover'
                : 'bg-surface-hover text-muted'
            }`}
            title="Send message"
            aria-label="Send message"
          >
            <Icon name="campaigns" size={20} className="w-5 h-5" />
          </button>
        </div>

        {/* Opted out notice */}
        {!hasSmsPermission(client) && (
          <p className="text-xs text-danger mt-2 text-center">
            {client.optedOut ? 'This client has opted out and cannot receive messages.' : 'Record SMS permission on the Clients page before sending.'}
          </p>
        )}

        {/* Character count */}
        <p className="text-xs text-muted mt-2 text-center">
          {messageText.length} / 160 characters
        </p>
      </div>
    </div>
  );
}
