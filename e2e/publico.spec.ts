// Fase 9: fluxos públicos (sem sessão). Não gravam nada nem enviam credenciais ao Supabase.
import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

/** Falha o teste se a página escrever erros na consola (excepto falhas de rede esperadas). */
function vigiarConsola(page: Page) {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text())
  })
  return erros
}

// Em todos os testes: a política de segurança (CSP) não pode bloquear nada.
const bloqueios = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const lista: string[] = []
  bloqueios.set(page, lista)
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) lista.push(m.text()) })
})
test.afterEach(async ({ page }) => {
  expect(bloqueios.get(page), 'a CSP bloqueou recursos').toEqual([])
})

test('o script do tema corre (permitido pela CSP)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('phakiti-tema', 'escuro'))
  await page.goto('./')
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('os PDF geram-se com a CSP activa (jsPDF com imagem)', async ({ page }) => {
  const pasta = path.join(process.cwd(), 'dist', 'assets')
  const ficheiro = fs.readdirSync(pasta).find((n) => /^jspdf.*\.js$/.test(n))
  expect(ficheiro, 'módulo jsPDF no build').toBeTruthy()
  await page.goto('./')
  const tamanho = await page.evaluate(async (url) => {
    const { jsPDF } = await import(url)
    // imagem PNG de 1×1 em data: (como o logótipo nos recibos)
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
    pdf.addImage(png, 'PNG', 10, 10, 10, 10)
    pdf.text('Recibo de teste — Original', 10, 30)
    return pdf.output('arraybuffer').byteLength
  }, `/phakiti/assets/${ficheiro}`)
  expect(tamanho).toBeGreaterThan(500)
})

test('página inicial abre e o simulador responde', async ({ page }) => {
  const erros = vigiarConsola(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Simule um crédito em segundos.' })).toBeVisible()
  const metodos = page.getByRole('group', { name: 'Método de cálculo' }).getByRole('button')
  const ultimo = metodos.last()
  await ultimo.click()
  await expect(ultimo).toHaveAttribute('aria-pressed', 'true')
  expect(erros).toEqual([])
})

test('entrar: valida os campos sem contactar o servidor', async ({ page }) => {
  const pedidos: string[] = []
  page.on('request', (r) => { if (r.url().includes('/auth/v1/token')) pedidos.push(r.url()) })
  await page.goto('login')
  await page.getByRole('button', { name: 'Entrar no portal' }).click()
  await expect(page.getByText('Email inválido.')).toBeVisible()
  await expect(page.getByText('Indique a palavra-passe.')).toBeVisible()
  await page.getByPlaceholder('nome@instituicao.co.mz').fill('isto-nao-e-email')
  await page.getByRole('button', { name: 'Entrar no portal' }).click()
  await expect(page.getByText('Email inválido.')).toBeVisible()
  expect(pedidos).toEqual([])
})

test('registar: valida os campos obrigatórios e os termos', async ({ page }) => {
  await page.goto('registar')
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByText('Indique o nome da instituição.')).toBeVisible()
  await expect(page.getByText('Indique o seu nome.')).toBeVisible()
  await expect(page.getByText('Email inválido.')).toBeVisible()
  await expect(page.getByText('Mínimo de 8 caracteres.')).toBeVisible()
  await expect(page.getByText('Tem de aceitar os termos para continuar.')).toBeVisible()
})

for (const rota of ['app', 'app/clientes', 'app/emprestimos', 'app/pagamentos', 'superadmin']) {
  test(`sem sessão, /${rota} leva ao ecrã de entrada`, async ({ page }) => {
    await page.goto(rota)
    await expect(page).toHaveURL(/\/phakiti\/login/)
    await expect(page.getByRole('button', { name: 'Entrar no portal' })).toBeVisible()
  })
}

test('rota desconhecida volta à página inicial', async ({ page }) => {
  await page.goto('nao-existe')
  await expect(page).toHaveURL(/\/phakiti\/?$/)
  await expect(page.getByRole('heading', { name: 'Simule um crédito em segundos.' })).toBeVisible()
})

test('termos e privacidade abrem', async ({ page }) => {
  for (const rota of ['termos', 'privacidade']) {
    await page.goto(rota)
    await expect(page.getByRole('heading').first()).toBeVisible()
  }
})

test('a aplicação pode ser instalada (manifesto PWA)', async ({ request }) => {
  const r = await request.get('manifest.webmanifest')
  expect(r.ok()).toBe(true)
  const m = await r.json()
  expect(m.short_name).toBe('Phakiti')
  expect(m.start_url).toBe('/phakiti/app')
})
