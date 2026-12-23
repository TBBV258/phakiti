import { defineConfig, devices } from '@playwright/test'

// Testes de ponta a ponta no navegador, sobre o build de produção (mesmo caminho do GitHub Pages).
// Os fluxos com sessão (e2e/fluxos.spec.ts) só correm com E2E_EMAIL e E2E_PALAVRA_PASSE
// de uma conta de TESTE: o primeiro acesso regista este navegador como dispositivo da conta.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/phakiti/',
    locale: 'pt-PT',
    timezoneId: 'Africa/Maputo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'computador', use: { ...devices['Desktop Chrome'] } },
    { name: 'telemovel', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/phakiti/',
    env: { PHAKITI_BASE: '/phakiti/' },
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
})
