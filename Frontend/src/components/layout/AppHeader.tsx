import { Moon, Sun, User } from 'lucide-react';
import { DEMO_USER_ID } from '../../api/apiClient';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';

function BrandMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" className="fill-volt" />
      <path
        d="M17.8 5.5 8.5 18h6.2l-1 8.5L23.5 14h-6.3l.6-8.5Z"
        className="fill-volt-on"
      />
    </svg>
  );
}

export function AppHeader() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark />
          <div className="min-w-0">
            <h1 className="display truncate text-lg font-bold leading-tight text-ink">
              EV Carbon Charge
            </h1>
            <p className="hidden truncate text-xs text-muted sm:block">
              Miks energetyczny UK · Okno ładowania · Rezerwacje
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            title="Aktywny identyfikator użytkownika wysyłany w nagłówku X-User-Id"
            className="hidden h-10 items-center gap-2 rounded-control border border-line-strong px-3 text-xs text-muted sm:inline-flex"
          >
            <User className="h-3.5 w-3.5 text-volt-ink" aria-hidden="true" />
            <span className="sr-only">Użytkownik:</span>
            <span className="num text-ink">{DEMO_USER_ID}</span>
          </div>

          <Button
            variant="secondary"
            size="icon"
            onClick={toggleTheme}
            aria-label={isDark ? 'Przełącz na tryb jasny' : 'Przełącz na tryb ciemny'}
          >
            {isDark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
