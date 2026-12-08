'use client';

import { Icon } from '@/lib/components/ui/Icon';
import { useMemo } from 'react';
import { useForm } from '@/lib/hooks/useForm';
import type { Campaign, CreateCampaignInput, AudienceType } from '@/lib/types';
import { useTemplates, useClientCount } from '@/lib/hooks/useApi';
import { ClientPicker } from './ClientPicker';

interface CampaignFormProps {
  campaign?: Campaign | null;
  onSubmit: (data: CreateCampaignInput) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

const RECURRENCE_OPTIONS: { value: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'; label: string }[] = [
  { value: 'NONE', label: 'None' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
];

const AUDIENCE_OPTIONS: { value: AudienceType; title: string; description: string }[] = [
  {
    value: 'ALL',
    title: 'All clients',
    description: 'Send to clients with recorded permission for this message type.',
  },
  {
    value: 'PREV_YEAR_ACTIVE',
    title: 'Previous tax year active',
    description: 'Send to clients whose taxFiledDate falls in the prior calendar year. (Requires the CSV import to be run to populate taxFiledDate.)',
  },
  {
    value: 'MANUAL',
    title: 'Manual selection',
    description: 'Pick specific clients below. Selections without required permission are excluded at send time.',
  },
];

/** Returns the prior calendar year as the bracketed window the backend uses. */
function priorTaxYearWindow(): string {
  const now = new Date();
  const y = now.getFullYear() - 1;
  return `Jan 1, ${y} – Dec 31, ${y}`;
}

// Form validation function - moved outside to prevent recreation on every render
const validateCampaignForm = (values: CreateCampaignInput) => {
  const errors: Record<string, string> = {};
  if (!values.name || !values.name.trim()) {
    errors.name = 'Campaign name is required';
  } else if (values.name.trim().length > 100) {
    errors.name = 'Name must be at most 100 characters';
  }
  if (values.description && values.description.length > 500) {
    errors.description = 'Description must be at most 500 characters';
  }
  if (values.scheduleTime) {
    const chosen = new Date(values.scheduleTime);
    if (Number.isNaN(chosen.getTime())) {
      errors.scheduleTime = 'Invalid date';
    } else if (chosen.getTime() <= Date.now()) {
      errors.scheduleTime = 'Schedule time must be in the future';
    }
  }
  if (values.audience === 'MANUAL' && (values.manualRecipientIds ?? []).length === 0) {
    errors.manualRecipientIds = 'Select at least one client';
  }
  return errors;
};

export function CampaignForm({ campaign, onSubmit, onCancel, isLoading }: CampaignFormProps) {
  const [formState, formHandlers] = useForm<CreateCampaignInput>(
    { name: campaign?.name || '', description: campaign?.description || '', templateId: campaign?.templateId || '',
      scheduleTime: campaign?.scheduleTime ? toDatetimeLocalValue(campaign.scheduleTime) : '',
      recurrence: (campaign?.recurrence || 'NONE') as CreateCampaignInput['recurrence'],
      audience: campaign?.audience || 'ALL', manualRecipientIds: campaign?.manualRecipientIds || [] },
    validateCampaignForm
  );

  const { values: formData, errors } = formState;
  const { handleChange, setFieldValue } = formHandlers;
  // Note: reset is available but not used directly in this component

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validation = validateCampaignForm(formData);
    formHandlers.setErrors(validation);
    if (Object.keys(validation).length) return;

    const submitData: CreateCampaignInput = {
      name: formData.name.trim(),
      ...(formData.description?.trim() && { description: formData.description.trim() }),
      templateId: formData.templateId || null,
      scheduleTime: formData.scheduleTime ? new Date(formData.scheduleTime).toISOString() : null,
      recurrence: formData.recurrence || 'NONE',
      audience: formData.audience ?? 'ALL',
      ...(formData.audience === 'MANUAL' && { manualRecipientIds: formData.manualRecipientIds ?? [] }),
    };
    onSubmit(submitData);
  };

  // Load templates for the picker dropdown.
  const { data: templates, isLoading: isLoadingTemplates } = useTemplates();
  const templateOptions = templates ?? [];

  // Handle audience changes - clear errors when switching
  const handleAudienceChange = (next: AudienceType) => {
    setFieldValue('audience', next);
    // Clear audience and manualRecipientIds errors when switching
    if (errors.audience) {
      formHandlers.clearError('audience');
    }
    if (errors.manualRecipientIds) {
      formHandlers.clearError('manualRecipientIds');
    }
  };

  // Handle manual recipient IDs changes
  const handleManualIdsChange = (ids: string[]) => {
    setFieldValue('manualRecipientIds', ids);
    if (errors.manualRecipientIds) {
      formHandlers.clearError('manualRecipientIds');
    }
  };

  const isEditMode = !!campaign;
  const priorYearLabel = useMemo(() => priorTaxYearWindow(), []);

  // Live audience-resolved count: server returns opted-in counts for ALL /
  // PREV_YEAR_ACTIVE. The hook is disabled when audience is MANUAL because
  // the picked ids live in local form state and the picker can give an
  // instant count on its own.
  const serverAudience = formData.audience === 'ALL' || formData.audience === 'PREV_YEAR_ACTIVE'
    ? formData.audience
    : undefined;
  const { data: serverCount, isFetching: isFetchingCount } = useClientCount({
    audience: serverAudience,
    consentType: templates?.find(template => template.id === formData.templateId)?.category === 'MARKETING' ? 'MARKETING' : 'SMS',
  });

  const manualPickedCount = (formData.manualRecipientIds ?? []).length;

  return (
    <form onSubmit={handleSubmit} className="app-theme space-y-5">
      {/* Basics */}
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-secondary mb-1">
          Campaign Name <span className="text-danger">*</span>
        </label>
        <input
          type="text"
          id="name"
          name="name"
          value={formData.name}
          onChange={handleChange}
          maxLength={100}
          className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors ${
            errors.name ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
          }`}
          placeholder="Spring Promo 2026"
        />
        {errors.name && (
          <p className="mt-1 text-sm text-danger">{errors.name}</p>
        )}
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-secondary mb-1">
          Description
        </label>
        <textarea
          id="description"
          name="description"
          value={formData.description || ''}
          onChange={handleChange}
          rows={2}
          maxLength={500}
          className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors resize-none ${
            errors.description ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
          }`}
          placeholder="Optional notes for the team"
        />
        {errors.description && (
          <p className="mt-1 text-sm text-danger">{errors.description}</p>
        )}
      </div>

      {/* Template */}
      <div>
        <label htmlFor="templateId" className="block text-sm font-medium text-secondary mb-1">
          Template
        </label>
        <select
          id="templateId"
          name="templateId"
          value={formData.templateId || ''}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors"
          disabled={isLoadingTemplates}
        >
          <option value="">— None —</option>
          {templateOptions.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.category.toLowerCase()})
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted">
          Recurrence uses this time in UTC. The campaign can be saved without a template, but it can&apos;t be sent until one is assigned.
        </p>
      </div>

      {/* Schedule */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="scheduleTime" className="block text-sm font-medium text-secondary mb-1">
            Schedule Time (your local timezone)
          </label>
          <input
            type="datetime-local"
            id="scheduleTime"
            name="scheduleTime"
            value={formData.scheduleTime || ''}
            onChange={handleChange}
            className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors ${
              errors.scheduleTime ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
            }`}
          />
          {errors.scheduleTime && (
            <p className="mt-1 text-sm text-danger">{errors.scheduleTime}</p>
          )}
        </div>

        <div>
          <label htmlFor="recurrence" className="block text-sm font-medium text-secondary mb-1">
            Recurrence
          </label>
          <select
            id="recurrence"
            name="recurrence"
            value={formData.recurrence || 'NONE'}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors"
          >
            {RECURRENCE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audience */}
      <div>
        <label className="block text-sm font-medium text-secondary mb-1">
          Audience
        </label>
        <div className="space-y-2">
          {AUDIENCE_OPTIONS.map((opt) => {
            const checked = formData.audience === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                  checked ? 'border-accent-line bg-accent-soft' : 'border-line-strong hover:bg-raised'
                }`}
              >
                <input
                  type="radio"
                  name="audience"
                  value={opt.value}
                  checked={checked}
                  onChange={() => handleAudienceChange(opt.value)}
                  className="mt-0.5 w-4 h-4 border-line-strong text-secondary placeholder:text-muted focus:ring-focus"
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-primary">{opt.title}</span>
                  <span className="block text-xs text-muted mt-0.5">
                    {opt.value === 'PREV_YEAR_ACTIVE' ? `${opt.description} (${priorYearLabel})` : opt.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        {/* Manual picker (only when selected) */}
        {formData.audience !== 'MANUAL' && (
          <p className="mt-3 pl-7 text-xs text-secondary" data-testid="audience-count">
            {formData.audience === 'PREV_YEAR_ACTIVE' && isFetchingCount ? (
              <span className="text-muted">Counting eligible clients from {priorYearLabel}…</span>
            ) : formData.audience === 'PREV_YEAR_ACTIVE' && serverCount ? (
              <>
                Will target{' '}
                <strong className="text-primary">
                  {serverCount.count.toLocaleString()}
               </strong>{' '}
                eligible client{serverCount.count === 1 ? '' : 's'} from {priorYearLabel}.
                {serverCount.count === 0 && (
                  <span className="block mt-1 text-warning">
                    (audience will be empty — CSV import hasn&apos;t populated taxFiledDate yet.)
                   </span>
                )}
              </>
            ) : formData.audience === 'ALL' && serverCount ? (
              <>
                Will target{' '}
                <strong className="text-primary">
                  {serverCount.count.toLocaleString()}
               </strong>{' '}
                eligible client{serverCount.count === 1 ? '' : 's'}.
                {serverCount.count === 0 && (
                  <span className="block mt-1 text-warning">
                    (no eligible clients exist yet.)
                   </span>
                )}
              </>
            ) : (
              <span className="text-muted">Counting eligible clients…</span>
            )}
          </p>
        )}
        {formData.audience === 'MANUAL' && (
          <p className="mt-3 pl-7 text-xs text-secondary">
            Will target{' '}
            <strong className="text-primary">
              {manualPickedCount.toLocaleString()}
           </strong>{' '}
            client{manualPickedCount === 1 ? '' : 's'} from your manual selection.
            Opted-out picks are filtered at send time.
          </p>
        )}

        {/* Manual picker (only when selected) */}
        {formData.audience === 'MANUAL' && (
          <div className="mt-3 pl-7">
            <ClientPicker
                consentType={templates?.find(template => template.id === formData.templateId)?.category === 'MARKETING' ? 'MARKETING' : 'SMS'}
              selectedIds={formData.manualRecipientIds ?? []}
              onChange={handleManualIdsChange}
            />
            {errors.manualRecipientIds && (
              <p className="mt-1 text-sm text-danger">{errors.manualRecipientIds}</p>
            )}
          </div>
        )}
      </div>

      {/* Hint */}
      <p className="text-xs text-muted">
        Campaigns in DRAFT or SCHEDULED can be edited; RUNNING and COMPLETED campaigns are
        locked because their recipient list has already been resolved.
      </p>

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-4 border-t border-line">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoading}
          className="px-4 py-2 text-secondary bg-raised hover:bg-surface-active rounded-lg transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2 text-action-foreground bg-action hover:bg-action-hover rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
        >
          {isLoading && (
            <Icon name="loader" size={16} className="animate-spin h-4 w-4" />
          )}
          {isEditMode ? 'Update Campaign' : 'Create Campaign'}
        </button>
      </div>
    </form>
  );
}

/**
 * Convert an ISO timestamp (from the API) to the value expected by an
 * <input type="datetime-local">: yyyy-MM-ddTHH:mm (local-tz-naive).
 */
function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}