import confetti from 'canvas-confetti';

const COLORS = ['#c4f52a', '#ffffff'];
const DURATION_MS = 1500;

/**
 * Short "side cannon" confetti burst from the bottom-left and bottom-right corners, so the
 * centre of the screen (form and toast) stays readable. canvas-confetti has no duration option
 * for a single burst, so small bursts are fired every frame for ~1.5 s.
 * Skipped entirely when the user prefers reduced motion.
 */
export function celebrateBooking(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const end = Date.now() + DURATION_MS;
  const shared = {
    particleCount: 4,
    spread: 60,
    startVelocity: 55,
    ticks: 160,
    colors: COLORS,
    zIndex: 60,
    disableForReducedMotion: true,
  } satisfies confetti.Options;

  const frame = () => {
    void confetti({ ...shared, angle: 60, origin: { x: 0, y: 1 } });
    void confetti({ ...shared, angle: 120, origin: { x: 1, y: 1 } });
    if (Date.now() < end) {
      requestAnimationFrame(frame);
    }
  };
  frame();
}
