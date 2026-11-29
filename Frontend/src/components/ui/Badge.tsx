import type { ReactNode } from 'react';

type BadgeVariant = 'volt' | 'grid' | 'danger' | 'neutral';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  volt: 'border-volt-ink/40 bg-volt/15 text-volt-ink',
  grid: 'border-grid/45 bg-grid/10 text-grid',
  danger: 'border-danger/45 bg-danger/10 text-danger',
  neutral: 'border-line-strong/60 bg-surface-2 text-muted',
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({ children, variant = 'neutral', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-xs font-semibold ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
