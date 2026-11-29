import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  /** id of the heading that names this region (set by CardHeader's `id`). */
  labelledBy?: string;
}

export function Card({ children, className = '', labelledBy }: CardProps) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={`rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-7 ${className}`}
    >
      {children}
    </section>
  );
}

interface CardHeaderProps {
  id?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function CardHeader({ id, title, subtitle, action, icon }: CardHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2
          id={id}
          className="display flex items-center gap-2.5 text-xl font-semibold leading-tight text-ink"
        >
          {icon ? (
            <span className="text-volt-ink" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          {title}
        </h2>
        {subtitle ? <p className="mt-1.5 max-w-[62ch] text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Lightweight divider-separated block inside a Card; replaces nested bordered cards. */
export function Subsection({
  title,
  icon,
  aside,
  children,
}: {
  title: string;
  icon?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-line pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          {icon ? (
            <span className="text-volt-ink" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          {title}
        </h3>
        {aside ? <span className="text-xs text-muted">{aside}</span> : null}
      </div>
      {children}
    </div>
  );
}
