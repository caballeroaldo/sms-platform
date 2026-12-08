'use client';
import { Icon } from '@/lib/components/ui/Icon';


/**
 * Loading Spinner Component
 */

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-8 h-8',
  lg: 'w-12 h-12',
};

export function Spinner({ size = 'md', className = '' }: SpinnerProps) {
  return (
    <span className={`inline-flex ${className}`} role="status" aria-label="Loading">
      <Icon name="loader" className={`${sizeClasses[size]} animate-spin text-accent`} />
      <span className="sr-only">Loading...</span>
    </span>
  );
}

export function LoadingScreen({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
      <Spinner size="lg" />
      <p className="text-secondary">{message}</p>
    </div>
  );
}

export default Spinner;