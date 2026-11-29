import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast, type ToastVariant } from '../../context/ToastContext';
import { Button } from './Button';

const ACCENT: Record<ToastVariant, string> = {
  success: 'text-volt-ink',
  error: 'text-danger',
  info: 'text-info',
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  const common = `h-5 w-5 shrink-0 ${ACCENT[variant]}`;
  if (variant === 'success') return <CheckCircle2 className={common} aria-hidden="true" />;
  if (variant === 'error') return <AlertCircle className={common} aria-hidden="true" />;
  return <Info className={common} aria-hidden="true" />;
}

export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex items-start gap-3 rounded-panel border border-line-strong bg-surface p-4 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)]"
          >
            <ToastIcon variant={toast.variant} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{toast.description}</p>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => dismissToast(toast.id)}
              aria-label="Zamknij powiadomienie"
              className="-mr-2 -mt-2 h-8 w-8"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
