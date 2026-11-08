import { defineConfig } from 'vitest/config'

// Configuración propia para los tests: sin el plugin de Cloudflare, que levanta su propio servidor.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
})
