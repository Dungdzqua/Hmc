import React from 'react';
import { Loader2 } from 'lucide-react';

export interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-4 w-4',
  md: 'h-7 w-7',
  lg: 'h-10 w-10',
};

/**
 * Reusable spinning loader with optional Vietnamese status label.
 */
export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  label,
  className = '',
}) => {
  return (
    <div className={`inline-flex flex-col items-center justify-center gap-2 ${className}`}>
      <Loader2
        className={`animate-spin text-indigo-600 ${SIZE_CLASSES[size]}`}
        aria-hidden="true"
      />
      {label ? <span className="text-sm font-medium text-slate-600">{label}</span> : null}
    </div>
  );
};

/**
 * Centered full-viewport loading overlay used during initial session verification.
 */
export const FullPageLoader: React.FC<{ label?: string }> = ({
  label = 'Đang tải dữ liệu...',
}) => {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 px-4">
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-8 py-6 shadow-sm">
        <LoadingSpinner size="lg" label={label} />
      </div>
    </div>
  );
};

/**
 * Reusable skeleton block for placeholder UI states.
 */
export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => {
  return <div className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} />;
};

/**
 * Skeleton card mimicking list/summary cards while data is loading.
 */
export const LoadingCard: React.FC<{ rows?: number; className?: string }> = ({
  rows = 3,
  className = '',
}) => {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}
      aria-busy="true"
      aria-label="Đang tải"
    >
      <div className="space-y-3">
        <SkeletonBlock className="h-5 w-2/5" />
        {Array.from({ length: rows }).map((_, idx) => (
          <SkeletonBlock key={idx} className={idx === rows - 1 ? 'h-4 w-3/4' : 'h-4 w-full'} />
        ))}
      </div>
    </div>
  );
};

export default LoadingSpinner;
