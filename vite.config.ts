import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Em pastas de rede (ex.: \\SMA-ATLAS\...) o observador de ficheiros falha.
// Nesses casos arrancar com PHAKITI_SEM_WATCH=1 (as alterações exigem reiniciar).
const semWatch = process.env.PHAKITI_SEM_WATCH === '1'

// Caminho base do site: '/' localmente; '/phakiti/' no GitHub Pages (definido no workflow).
const base = process.env.PHAKITI_BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-32.png', 'favicon-64.png', 'apple-touch-icon.png', 'logo-simbolo.png', 'icons.svg'],
      manifest: {
        name: 'Phakiti — Microcrédito',
        short_name: 'Phakiti',
        description: 'Plataforma SaaS de microcrédito para Moçambique',
        lang: 'pt',
        start_url: `${base}app`,
        scope: base,
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#2f4b4d',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,jpg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        // Pré-visualizações de branches (publicadas em <base>previa/<branch>/) têm a sua própria app
        navigateFallbackDenylist: [/\/previa\//],
      },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  server: {
    port: 5173,
    watch: semWatch ? null : undefined,
  },
})
