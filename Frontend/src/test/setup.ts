import '@testing-library/jest-dom/vitest';

// jsdom has no matchMedia (used by framer-motion's reduced-motion check and the theme hook).
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// Recharts' ResponsiveContainer relies on ResizeObserver.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver = ResizeObserverStub;

// Booking success triggers a canvas confetti burst; jsdom has no canvas, so keep scroll APIs inert.
Element.prototype.scrollIntoView = () => {};
