import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Deterministic date formatting in assertions, independent of the developer's machine.
process.env.TZ = 'UTC';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
