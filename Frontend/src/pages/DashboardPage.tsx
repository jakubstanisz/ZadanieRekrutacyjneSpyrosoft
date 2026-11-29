import { useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { BookingWorkspace } from '../components/booking/BookingWorkspace';
import type { PrefilledWindow } from '../components/booking/CreateBookingForm';
import { MyBookingsList } from '../components/booking/MyBookingsList';
import { ChargingWindowOptimizer } from '../components/energy/ChargingWindowOptimizer';
import { EnergyMixSection } from '../components/energy/EnergyMixSection';
import { useToast } from '../context/ToastContext';

const ENTRANCE = {
  hidden: { opacity: 0.001, y: 10 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export function DashboardPage() {
  const [prefilledWindow, setPrefilledWindow] = useState<PrefilledWindow | null>(null);
  const bookingSectionRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  const handleApplyWindowToBooking = useCallback(
    (startTime: string, durationHours: number) => {
      setPrefilledWindow({
        startTime,
        durationHours,
        nonce: Date.now(),
      });
      bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast({
        variant: 'info',
        title: 'Uzupełniono formularz rezerwacji',
        description: `Wybrano rekomendowane okno na ${durationHours} h. Wybierz ładowarkę i potwierdź rezerwację.`,
      });
    },
    [showToast],
  );

  return (
    <main id="glowna-tresc" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <motion.div variants={ENTRANCE} initial="hidden" animate="show" custom={0}>
        <ChargingWindowOptimizer onApplyWindowToBooking={handleApplyWindowToBooking} />
      </motion.div>

      <motion.div variants={ENTRANCE} initial="hidden" animate="show" custom={1}>
        <EnergyMixSection />
      </motion.div>

      <motion.div
        ref={bookingSectionRef}
        variants={ENTRANCE}
        initial="hidden"
        animate="show"
        custom={2}
        className="grid scroll-mt-20 items-start gap-6 lg:grid-cols-12"
      >
        <div className="lg:col-span-7">
          <BookingWorkspace prefilledWindow={prefilledWindow} />
        </div>
        <div className="lg:col-span-5">
          <MyBookingsList />
        </div>
      </motion.div>
    </main>
  );
}
