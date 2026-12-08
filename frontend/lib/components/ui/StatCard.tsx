'use client';
import { Icon, type IconName } from '@/lib/components/ui/Icon';

/**
 * Stat Card Component
 */

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: IconName;
  trend?: {
    value: number;
    isPositive: boolean;
  };
}


export function StatCard({
  title,
  value,
  subtitle,
  icon,
  trend,
}: StatCardProps) {
  return (
    <div className="bg-surface rounded-xl border border-line p-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-secondary">{title}</p>
          <p className="mt-2 text-3xl font-semibold text-primary">{value}</p>
          {subtitle && (
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
          )}
          {trend && (
            <p className={`mt-2 text-sm font-medium ${
              trend.isPositive ? 'text-success' : 'text-danger'
            }`}>
              <Icon name={trend.isPositive ? 'arrow-up' : 'arrow-down'} size={14} />
              <span className="sr-only">{trend.isPositive ? 'Increase' : 'Decrease'}</span> {Math.abs(trend.value)}%
            </p>
          )}
        </div>
        <div className="rounded-lg border border-line bg-raised p-3 text-secondary">
          <Icon name={icon} size={24} />
        </div>
      </div>
    </div>
  );
}

export default StatCard;