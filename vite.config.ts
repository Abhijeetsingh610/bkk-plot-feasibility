import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// maplibre-gl v6 runs its tile worker as an ES module; MapView imports it with `?worker&url`
// so Vite bundles the worker and its shared chunk for both dev and production.
// BASE_PATH is set by the GitHub Pages workflow (site served from /<repo>/).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  worker: { format: 'es' },
})
