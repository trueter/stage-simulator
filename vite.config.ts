import { defineConfig } from 'vite';

// One config for every event. `pnpm dev <event>` and `pnpm build <event>` pass the event's folder as the root.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2023', chunkSizeWarningLimit: 1500 },
});
