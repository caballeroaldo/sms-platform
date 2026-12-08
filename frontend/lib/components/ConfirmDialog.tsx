'use client';

import { Icon } from '@/lib/components/ui/Icon';
import { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  isLoading?: boolean;
}

export function ConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) {
      // Focus cancel button by default for safety
      cancelButtonRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const variantStyles = {
    danger: {
      icon: (
        <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-danger-soft">
          <Icon name="alert-triangle" size={24} className="h-6 w-6 text-danger" />
        </div>
      ),
      confirmButton: 'bg-red-600 hover:bg-red-700 focus:ring-focus',
      iconBg: 'bg-danger-soft',
    },
    warning: {
      icon: (
        <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-warning-soft">
          <Icon name="alert-circle" size={24} className="h-6 w-6 text-warning" />
        </div>
      ),
      confirmButton: 'bg-amber-700 hover:bg-amber-800 focus:ring-focus',
      iconBg: 'bg-warning-soft',
    },
    info: {
      icon: (
        <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-accent-soft">
          <Icon name="info" size={24} className="h-6 w-6 text-accent" />
        </div>
      ),
      confirmButton: 'bg-action hover:bg-action-hover focus:ring-focus',
      iconBg: 'bg-accent-soft',
    },
  };

  const styles = variantStyles[variant];

  return (
    <div className="app-theme fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onCancel}
      />

      {/* Dialog */}
      <div className="relative bg-surface rounded-xl shadow-2xl max-w-md w-full mx-4 transform transition-all animate-in fade-in zoom-in-95 duration-200">
        <div className="p-6">
          {/* Icon */}
          <div className={`mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full ${styles.iconBg} mb-4`}>
            {styles.icon.props.children}
          </div>

          {/* Title */}
          <h3 className="text-lg font-semibold text-primary text-center mb-2">
            {title}
          </h3>

          {/* Message */}
          <p className="text-sm text-secondary text-center mb-6">
            {message}
          </p>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              ref={cancelButtonRef}
              type="button"
              onClick={onCancel}
              disabled={isLoading}
              className="flex-1 px-4 py-2.5 text-secondary bg-raised hover:bg-surface-active rounded-lg font-medium transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-focus"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className={`flex-1 px-4 py-2.5 text-action-foreground rounded-lg font-medium transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-2 ${styles.confirmButton}`}
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <Icon name="loader" size={16} className="animate-spin h-4 w-4" />
                  Processing...
                </span>
              ) : (
                confirmLabel
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}