import { MotionConfig } from 'framer-motion';
import { AppHeader } from './components/layout/AppHeader';
import { ToastViewport } from './components/ui/ToastViewport';
import { DashboardPage } from './pages/DashboardPage';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-bg text-ink">
        <a
          href="#glowna-tresc"
          className="sr-only rounded-control bg-volt px-3 py-2 text-sm font-semibold text-volt-on focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
        >
          Przejdź do treści
        </a>
        <AppHeader />
        <DashboardPage />
        <ToastViewport />
      </div>
    </MotionConfig>
  );
}

export default App;
