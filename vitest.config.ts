import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Testes unitários (lógica pura e fila offline). Os testes da base de dados são pgTAP: npm run test:db
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
