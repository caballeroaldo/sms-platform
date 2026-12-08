'use client';

/**
 * Templates Page
 * List and manage message templates
 */

import { Icon } from '@/lib/components/ui/Icon';
import { useState, useMemo } from 'react';
import {
  useTemplates,
  useCreateTemplate,
  useUpdateTemplate,
  useDeleteTemplate,
} from '@/lib/hooks/useApi';
import { LoadingScreen, StatusBadge } from '@/lib/components/ui';
import { useRequireAuth } from '@/lib/components/ProtectedRoute';
import { Modal } from '@/lib/components/Modal';
import { TemplateForm } from '@/lib/components/TemplateForm';
import { ConfirmDialog } from '@/lib/components/ConfirmDialog';
import type { Template, CreateTemplateInput } from '@/lib/types';

const CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'All Categories' },
  { value: 'ONBOARDING', label: 'Onboarding' },
  { value: 'MARKETING', label: 'Marketing' },
  { value: 'NOTIFICATION', label: 'Notification' },
  { value: 'TRANSACTIONAL', label: 'Transactional' },
  { value: 'ALERT', label: 'Alert' },
];

interface UsedInCampaign {
  id: string;
  name: string;
}

/**
 * Parse {{var}} placeholders out of content into segments for safe rendering
 * (every char is rendered as React children — no dangerouslySetInnerHTML).
 */
function parsePlaceholders(content: string): Array<{ kind: 'text' | 'placeholder'; value: string }> {
  const segments: Array<{ kind: 'text' | 'placeholder'; value: string }> = [];
  const regex = /\{\{(\w+)\}\}/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ kind: 'text', value: content.slice(lastIdx, match.index) });
    }
    segments.push({ kind: 'placeholder', value: match[1] });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < content.length) {
    segments.push({ kind: 'text', value: content.slice(lastIdx) });
  }
  return segments;
}

/**
 * Format camelCase variable name to a human-readable label.
 * firstName -> "First Name", appointmentTime -> "Appointment Time".
 */
function camelToLabel(s: string): string {
  if (!s) return s;
  return s
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase());
}

export default function TemplatesPage() {
  useRequireAuth();

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  // Modal + selection state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [deleteTemplateId, setDeleteTemplateId] = useState<string | null>(null);
  const [usedInCampaigns, setUsedInCampaigns] = useState<UsedInCampaign[] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Data
  const { data, isLoading, error } = useTemplates({
    category: categoryFilter || undefined,
  });
  const templates = data || [];

  // Mutations
  const createTemplate = useCreateTemplate({
    onSuccess: () => {
      setIsAddModalOpen(false);
      setErrorMessage(null);
    },
    onError: (err) => setErrorMessage(err || 'Failed to create template'),
  });

  const updateTemplate = useUpdateTemplate({
    onSuccess: () => {
      setIsEditModalOpen(false);
      setSelectedTemplate(null);
      setErrorMessage(null);
    },
    onError: (err) => setErrorMessage(err || 'Failed to update template'),
  });

  const deleteTemplate = useDeleteTemplate({
    onSuccess: () => {
      setDeleteTemplateId(null);
      setErrorMessage(null);
    },
    onError: (message, usedIn) => {
      // Close the dialog regardless — the page-level banner tells the user why.
      setDeleteTemplateId(null);
      if (usedIn && usedIn.length > 0) {
        setUsedInCampaigns(usedIn);
        setErrorMessage(null);
      } else {
        setErrorMessage(message || 'Failed to delete template');
        setUsedInCampaigns(null);
      }
    },
  });

  // Handlers
  const handleAddClick = () => {
    setIsAddModalOpen(true);
    setErrorMessage(null);
    setUsedInCampaigns(null);
  };

  const handleEditClick = (template: Template) => {
    setSelectedTemplate(template);
    setIsEditModalOpen(true);
    setErrorMessage(null);
  };

  const handlePreviewClick = (template: Template) => {
    setSelectedTemplate(template);
    setIsPreviewModalOpen(true);
  };

  const handleDeleteClick = (template: Template) => {
    setUsedInCampaigns(null);
    setErrorMessage(null);
    setDeleteTemplateId(template.id);
  };

  const handleAddSubmit = (input: CreateTemplateInput) => {
    createTemplate.mutate(input);
  };

  const handleEditSubmit = (input: CreateTemplateInput) => {
    if (selectedTemplate) {
      updateTemplate.mutate({ id: selectedTemplate.id, data: input });
    }
  };

  const handleDeleteConfirm = () => {
    if (deleteTemplateId) {
      deleteTemplate.mutate(deleteTemplateId);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteTemplateId(null);
    setUsedInCampaigns(null);
  };

  if (error) {
    console.error('Templates fetch error:', error);
  }

  // Preview parsing (memoized on the selected template's content)
  const previewContent = selectedTemplate?.content ?? '';
  const previewSegments = useMemo(
    () => parsePlaceholders(previewContent),
    [previewContent]
  );
  const previewPlaceholders = useMemo(
    () =>
      Array.from(
        new Set(
          (previewContent.match(/\{\{(\w+)\}\}/g) || []).map((m) =>
            m.replace(/[{}]/g, '')
          )
        )
      ),
    [previewContent]
  );

  return (
    <div className="app-theme p-6 max-w-7xl mx-auto">
      {/* Page Header - Dark theme matching navigation */}
      <div className="mb-6 pb-6 border-b border-line-strong flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-primary">Templates</h1>
          <p className="text-secondary mt-1">Message templates with variable support</p>
       </div>
        <button
          onClick={handleAddClick}
          className="bg-action text-action-foreground px-3 py-1.5 rounded-lg hover:bg-action-hover transition-colors flex items-center gap-1"
        >
          <Icon name="plus" size={16} /> New Template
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

      {/* usedIn Banner (delete-server returned 409) */}
      {usedInCampaigns && usedInCampaigns.length > 0 && (
        <div className="bg-warning-soft border border-warning-line text-warning rounded-lg p-4 mb-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <p className="font-semibold">
                Template is used in {usedInCampaigns.length} campaign
                {usedInCampaigns.length === 1 ? '' : 's'}
             </p>
              <ul className="text-sm mt-1 list-disc list-inside">
                {usedInCampaigns.map((c) => (
                  <li key={c.id}>{c.name}</li>
                ))}
             </ul>
              <p className="text-xs mt-2 text-warning">
                Remove this template from those campaigns first, or delete the campaigns themselves.
             </p>
           </div>
            <button
              onClick={() => setUsedInCampaigns(null)}
              className="text-warning hover:text-warning-hover text-xl leading-none"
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
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-4 py-2 border border-line-strong rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-secondary bg-surface"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
             </option>
            ))}
         </select>
       </div>
     </div>

      {/* Loading State */}
      {isLoading && <LoadingScreen message="Loading templates..." />}

      {/* Error State */}
      {error && !isLoading && (
        <div className="bg-danger-soft border border-danger-line text-danger rounded-lg p-4">
          <p className="font-semibold">Failed to load templates</p>
          <p className="text-sm mt-1">{String(error)}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-2 text-sm text-accent hover:text-accent-hover"
          >
            Click to reload
         </button>
       </div>
      )}

      {/* Templates Grid */}
      {!isLoading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {templates.length === 0 ? (
            <div className="col-span-full bg-surface rounded-xl shadow-sm border border-line p-12 text-center">
              <p className="text-muted">No templates found</p>
           </div>
          ) : (
            templates.map((template) => (
              <div
                key={template.id}
                className="bg-surface rounded-xl shadow-sm border border-line overflow-hidden hover:shadow-md transition-shadow flex flex-col"
              >
                <div className="p-6 flex-1">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-primary">
                        {template.name}
                     </h3>
                      <StatusBadge status={template.category} size="sm" />
                   </div>
                 </div>
                  <p className="text-sm text-secondary mb-4 whitespace-pre-wrap">
                    {template.content.length > 150
                      ? template.content.substring(0, 150) + '...'
                      : template.content}
                 </p>
                  {template.variables && template.variables.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {template.variables.map((variable) => (
                        <span
                          key={variable}
                          className="inline-flex items-center px-2 py-1 bg-raised text-secondary text-xs rounded font-mono"
                        >
                          {`{{${variable}}}`}
                       </span>
                      ))}
                   </div>
                  )}
               </div>
                <div className="px-6 py-4 bg-raised/50 border-t border-line flex justify-between items-center">
                  <span className="text-xs text-muted">
                    Created {new Date(template.createdAt).toLocaleDateString()}
                 </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => handleEditClick(template)}
                      title="Edit template" aria-label="Edit template"
                      className="p-1.5 rounded-md enabled:hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed text-accent enabled:hover:text-accent-hover"
                    >
                      <Icon name="edit" size={16} />
                   </button>
                    <button
                      onClick={() => handlePreviewClick(template)}
                      title="Preview template" aria-label="Preview template"
                      className="p-1.5 rounded-md enabled:hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed text-secondary enabled:hover:text-primary"
                    >
                      <Icon name="eye" size={16} />
                   </button>
                    <button
                      onClick={() => handleDeleteClick(template)}
                      title="Delete template" aria-label="Delete template"
                      className="p-1.5 rounded-md enabled:hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-focus disabled:text-subtle disabled:cursor-not-allowed text-danger enabled:hover:text-danger-hover"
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

      {/* Add Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="New Template"
        size="lg"
      >
        <TemplateForm
          onSubmit={handleAddSubmit}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={createTemplate.isPending}
        />
     </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title={selectedTemplate ? `Edit Template: ${selectedTemplate.name}` : 'Edit Template'}
        size="lg"
      >
        {selectedTemplate && (
          <TemplateForm
            template={selectedTemplate}
            onSubmit={handleEditSubmit}
            onCancel={() => {
              setIsEditModalOpen(false);
              setSelectedTemplate(null);
            }}
            isLoading={updateTemplate.isPending}
          />
        )}
     </Modal>

      {/* Preview Modal */}
      <Modal
        isOpen={isPreviewModalOpen}
        onClose={() => {
          setIsPreviewModalOpen(false);
          setSelectedTemplate(null);
        }}
        title={selectedTemplate ? `Preview: ${selectedTemplate.name}` : 'Preview'}
        size="lg"
      >
        {selectedTemplate && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StatusBadge status={selectedTemplate.category} size="sm" />
           </div>
            <div className="bg-raised/50 border border-line rounded-lg p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap text-secondary">
              {previewSegments.length === 0 ? (
                <span className="text-muted font-sans">(empty template)</span>
              ) : (
                previewSegments.map((seg, i) =>
                  seg.kind === 'text' ? (
                    <span key={i}>{seg.value}</span>
                  ) : (
                    <span
                      key={i}
                      className="inline-block mx-0.5 bg-cyan-soft border border-cyan-line text-cyan px-1.5 py-0.5 rounded text-xs font-medium"
                    >
                      {camelToLabel(seg.value)}
                   </span>
                  )
                )
              )}
           </div>
            {previewPlaceholders.length > 0 ? (
              <div className="bg-accent-soft border border-accent-line rounded-lg p-3">
                <p className="text-xs font-semibold text-accent">Variables referenced</p>
                <p className="text-xs text-accent mt-1 font-mono">
                  {previewPlaceholders.join(', ')}
               </p>
             </div>
            ) : (
              <div className="bg-raised/50 border border-line rounded-lg p-3">
                <p className="text-xs text-secondary">
                  No variables — this template will send verbatim.
               </p>
             </div>
            )}
         </div>
        )}
     </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTemplateId}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        title="Delete Template"
        message="Are you sure you want to delete this template? This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        isLoading={deleteTemplate.isPending}
      />
   </div>
  );
}
