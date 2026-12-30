import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Em pastas de rede (ex.: \\SMA-ATLAS\...) o observador de ficheiros falha.
// Nesses casos arrancar com PHAKITI_SEM_WATCH=1 (as alterações exigem reiniciar).
const semWatch = process.env.PHAKITI_SEM_WATCH === '1'

// Caminho base do site: '/' localmente; '/phakiti/' no GitHub Pages (definido no workflow).
const base = process.env.PHAKITI_BASE ?? '/'

// Endereço público do site (canonical, sitemap, partilha). Definido no workflow; localmente
// usa o do GitHub Pages.
// new URL() põe o domínio em minúsculas (o GitHub dá o nome do dono com maiúsculas)
const site = new URL(process.env.PHAKITI_SITE ?? 'https://tbbv258.github.io/phakiti/').href.replace(/\/?$/, '/')

// Páginas públicas: entram no sitemap e recebem uma cópia do index.html na sua pasta, para que o
// GitHub Pages as sirva com estado 200 (as outras rotas usam o 404.html, que é a mesma app).
const PUBLICAS = ['', 'login', 'registar', 'recuperar', 'termos', 'privacidade']

function paginasPublicas(): Plugin {
  let saida = 'dist'
  return {
    name: 'phakiti-paginas-publicas',
    apply: 'build',
    configResolved(c) {
      saida = path.resolve(c.root, c.build.outDir)
    },
    transformIndexHtml(html) {
      return html.replaceAll('%SITE%', site)
    },
    closeBundle() {
      const indice = path.join(saida, 'index.html')
      if (!fs.existsSync(indice)) return
      const html = fs.readFileSync(indice, 'utf8')
      for (const r of PUBLICAS.filter(Boolean)) {
        fs.mkdirSync(path.join(saida, r), { recursive: true })
        fs.writeFileSync(
          path.join(saida, r, 'index.html'),
          html.replace(/(<link rel="canonical" href=")[^"]*"/, `$1${site}${r}"`).replace(/(<meta property="og:url" content=")[^"]*"/, `$1${site}${r}"`),
        )
      }
      const hoje = new Date().toISOString().slice(0, 10)
      fs.writeFileSync(
        path.join(saida, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          PUBLICAS.map((r) => `  <url><loc>${site}${r}</loc><lastmod>${hoje}</lastmod></url>`).join('\n') +
          '\n</urlset>\n',
      )
      // Só tem efeito na raiz de um domínio próprio; no GitHub Pages de projecto fica como referência
      fs.writeFileSync(
        path.join(saida, 'robots.txt'),
        `User-agent: *\nDisallow: ${new URL(site).pathname}app\nDisallow: ${new URL(site).pathname}superadmin\nDisallow: ${new URL(site).pathname}previa/\nSitemap: ${site}sitemap.xml\n`,
      )
    },
  }
}

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    paginasPublicas(),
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
