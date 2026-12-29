import { defineConfig } from 'vite'
import { link } from './tools/link/serve.ts'
import { rekordbox } from './tools/rekordbox/serve.ts'
import { shell } from './tools/shell/shell.ts'

// One config for every event. `pnpm dev <event>` and `pnpm build <event>` pass the event's folder as the root.
export default defineConfig({
  base: './',
  plugins: [shell(), link(), rekordbox()],
  // A page that reports errors has its source beside it, so that Sentry can say which line failed
  build: { sourcemap: Boolean(process.env.VITE_STAGE_REPORTS), outDir: 'dist', emptyOutDir: true, target: 'es2023', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0, license: { fileName: 'licenses.md' } },
})
