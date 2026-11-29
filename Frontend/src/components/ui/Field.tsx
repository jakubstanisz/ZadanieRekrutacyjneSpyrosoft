import type { ReactNode } from 'react';

export const CONTROL_CLASSES =
  'h-11 w-full rounded-control border border-line-strong bg-surface-2 px-3 text-sm text-ink transition-colors hover:border-ink/50 aria-[invalid=true]:border-danger';

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ id, label, hint, children, className = '' }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-muted">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
