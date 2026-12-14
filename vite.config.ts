import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Set BASE_PATH when the site is served from a subpath, e.g. /housingcalculator/ on GitHub Pages.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
})
