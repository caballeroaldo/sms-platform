'use client';

import { Icon } from '@/lib/components/ui/Icon';
import { useForm } from '@/lib/hooks/useForm';
import type { Template, CreateTemplateInput, TemplateCategory } from '@/lib/types';

interface TemplateFormProps {
  template?: Template | null;
  onSubmit: (data: CreateTemplateInput) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

const TEMPLATE_CATEGORIES: { value: TemplateCategory; label: string }[] = [
  { value: 'ONBOARDING', label: 'Onboarding' },
  { value: 'MARKETING', label: 'Marketing' },
  { value: 'NOTIFICATION', label: 'Notification' },
  { value: 'TRANSACTIONAL', label: 'Transactional' },
  { value: 'ALERT', label: 'Alert' },
];

// Form validation function - moved outside to prevent recreation on every render
const validateTemplateForm = (values: CreateTemplateInput) => {
  const errors: Record<string, string> = {};
  if (!values.name || !values.name.trim()) {
    errors.name = 'Template name is required';
  } else if (values.name.trim().length > 100) {
    errors.name = 'Name must be at most 100 characters';
  }
  if (!values.content || !values.content.trim()) {
    errors.content = 'Template content is required';
  } else if (values.content.length > 1000) {
    errors.content = 'Content must be at most 1000 characters';
  }
  return errors;
};

export function TemplateForm({ template, onSubmit, onCancel, isLoading }: TemplateFormProps) {
  const [formState, formHandlers] = useForm<CreateTemplateInput>(
    { name: template?.name || '', category: template?.category || 'NOTIFICATION', content: template?.content || '' },
    validateTemplateForm
  );

  const { values: formData, errors } = formState;
  const { handleChange } = formHandlers;

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validation = validateTemplateForm(formData);
    formHandlers.setErrors(validation);
    if (Object.keys(validation).length) return;

    onSubmit({
      name: formData.name.trim(),
      category: formData.category,
      content: formData.content.trim(),
    });
  };

  const isEditMode = !!template;
  const placeholders = Array.from(
    new Set(
      Array.from(formData.content.matchAll(/\{\{(\w+)\}\}/g)).map((m) => m[1])
    )
  );

  return (
    <form onSubmit={handleSubmit} className="app-theme space-y-4">
      {/* Name */}
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-secondary mb-1">
          Template Name <span className="text-danger">*</span>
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
          placeholder="Appointment Reminder"
        />
        {errors.name && (
          <p className="mt-1 text-sm text-danger">{errors.name}</p>
        )}
      </div>

      {/* Category */}
      <div>
        <label htmlFor="category" className="block text-sm font-medium text-secondary mb-1">
          Category <span className="text-danger">*</span>
        </label>
        <select
          id="category"
          name="category"
          value={formData.category}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors"
        >
          {TEMPLATE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Content */}
      <div>
        <label htmlFor="content" className="block text-sm font-medium text-secondary mb-1">
          Content <span className="text-danger">*</span>
        </label>
        <textarea
          id="content"
          name="content"
          value={formData.content}
          onChange={handleChange}
          rows={6}
          maxLength={1000}
          className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors resize-none font-mono text-sm ${
            errors.content ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
          }`}
          placeholder="Hi {{firstName}}, your appointment is on January 15 at 10 AM."
        />
        {errors.content && (
          <p className="mt-1 text-sm text-danger">{errors.content}</p>
        )}
        {placeholders.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">Detected variables</span>
            {placeholders.map((p) => (
              <span
                key={p}
                className="inline-flex items-center px-1.5 py-0.5 bg-raised text-secondary text-xs rounded font-mono"
              >
                {`{{${p}}}`}
              </span>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-muted">Supported variables: firstName, lastName, name, phone, email. Enter appointment dates and times as message text.</p>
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
          {isEditMode ? 'Update Template' : 'Add Template'}
        </button>
      </div>
    </form>
  );
}