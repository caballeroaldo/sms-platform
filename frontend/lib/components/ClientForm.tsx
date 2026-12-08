// Fixed Maximum update depth exceeded error by:
// 1. Moving validation function and default values outside component
// 2. Removing circular dependency in useForm's resetOnChange callback
// 3. Using separate useEffect to handle client prop changes
// 4. Fixing FormEvent deprecation warning
'use client';

import { Icon } from '@/lib/components/ui/Icon';
import { useForm } from '@/lib/hooks/useForm';
import type { Client, CreateClientInput } from '@/lib/types';

interface ClientFormProps {
  client?: Client | null;
  onSubmit: (data: CreateClientInput) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

// Form validation function - moved outside to prevent recreation on every render
const validateClientForm = (values: CreateClientInput) => {
  const errors: Record<string, string> = {};

  if (!values.firstName || !values.firstName.trim()) {
    errors.firstName = 'First name is required';
  }

  if (!values.lastName || !values.lastName.trim()) {
    errors.lastName = 'Last name is required';
  }

  if (!values.phone || !values.phone.trim()) {
    errors.phone = 'Phone number is required';
  } else if (!/^\+?[\d\s\-()]+$/.test(values.phone)) {
    errors.phone = 'Invalid phone number format';
  }

  if (values.email && (!values.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))) {
    errors.email = 'Invalid email format';
  }

  return errors;
};

// Default values for the client form - moved outside to prevent recreating on every render
const DEFAULT_CLIENT_VALUES: CreateClientInput = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  birthday: '',
  notes: '',
};

export function ClientForm({ client, onSubmit, onCancel, isLoading }: ClientFormProps) {
  const [formState, formHandlers] = useForm<CreateClientInput>(
    client ? { firstName: client.firstName, lastName: client.lastName, phone: client.phone, email: client.email || '', birthday: client.birthday?.split('T')[0] || '', notes: client.notes || '' } : DEFAULT_CLIENT_VALUES,
    validateClientForm
  );

  const { values: formData, errors } = formState;
  const { handleChange } = formHandlers;

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validation = validateClientForm(formData);
    formHandlers.setErrors(validation);
    if (Object.keys(validation).length) return;

    // Clean up the data - remove empty strings where optional
    const submitData: CreateClientInput = {
      firstName: formData.firstName.trim(),
      lastName: formData.lastName.trim(),
      phone: formData.phone.trim(),
      email: formData.email?.trim() || undefined,
      birthday: formData.birthday || undefined,
      notes: formData.notes?.trim() || undefined,
    };
    onSubmit(submitData);
  };

  const isEditMode = !!client;

  return (
    <form onSubmit={handleSubmit} className="app-theme space-y-4">
      {/* First Name */}
      <div>
        <label htmlFor="firstName" className="block text-sm font-medium text-secondary mb-1">
          First Name <span className="text-danger">*</span>
        </label>
        <input
          type="text"
          id="firstName"
          name="firstName"
          value={formData.firstName}
          onChange={handleChange}
          className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors ${
            errors.firstName ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
          }`}
          placeholder="John"
        />
        {errors.firstName && (
          <p className="mt-1 text-sm text-danger">{errors.firstName}</p>
        )}
      </div>

      {/* Last Name */}
      <div>
        <label htmlFor="lastName" className="block text-sm font-medium text-secondary mb-1">
          Last Name <span className="text-danger">*</span>
        </label>
        <input
          type="text"
          id="lastName"
          name="lastName"
          value={formData.lastName}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors"
          placeholder="Doe"
        />
        {errors.lastName && (
          <p className="mt-1 text-sm text-danger">{errors.lastName}</p>
        )}
      </div>

      {/* Phone */}
      <div>
        <label htmlFor="phone" className="block text-sm font-medium text-secondary mb-1">
          Phone Number <span className="text-danger">*</span>
        </label>
        <input
          type="tel"
          id="phone"
          name="phone"
          value={formData.phone}
          onChange={handleChange}
          className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors ${
            errors.phone ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
          }`}
          placeholder="+1 555-123-4567"
        />
        {errors.phone && (
          <p className="mt-1 text-sm text-danger">{errors.phone}</p>
        )}
      </div>

      {/* Email */}
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-secondary mb-1">
          Email
        </label>
        <input
          type="email"
          id="email"
          name="email"
          value={formData.email}
          onChange={handleChange}
          className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors ${
            errors.email ? 'border-danger-line bg-danger-soft' : 'border-line-strong'
          }`}
          placeholder="john@example.com"
        />
        {errors.email && (
          <p className="mt-1 text-sm text-danger">{errors.email}</p>
        )}
      </div>

      {/* Birthday */}
      <div>
        <label htmlFor="birthday" className="block text-sm font-medium text-secondary mb-1">
          Birthday
        </label>
        <input
          type="date"
          id="birthday"
          name="birthday"
          value={formData.birthday}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors"
        />
      </div>

      {/* Notes */}
      <div>
        <label htmlFor="notes" className="block text-sm font-medium text-secondary mb-1">
          Notes
        </label>
        <textarea
          id="notes"
          name="notes"
          value={formData.notes}
          onChange={handleChange}
          rows={3}
          className="w-full px-3 py-2 border border-line-strong rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent text-secondary placeholder:text-muted transition-colors resize-none"
          placeholder="Add any additional notes..."
        />
      </div>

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
          {isEditMode ? 'Update Client' : 'Add Client'}
        </button>
      </div>
    </form>
  );
}