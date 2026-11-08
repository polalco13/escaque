import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

// El plugin de Cloudflare ejecuta el Worker (API + D1 local) dentro de `npm run dev`.
export default defineConfig({
  plugins: [react(), cloudflare()],
})
