// Fase 9: fluxos principais com sessão iniciada (só leitura: não cria nem altera dados).
//
// Precisa de uma conta de TESTE (nunca uma conta real de cliente):
//   E2E_EMAIL=... E2E_PALAVRA_PASSE=... npx playwright test fluxos
// O primeiro acesso regista o navegador como dispositivo «Teste automático» dessa conta.
// O estado fica em e2e/.estado.json (fora do git) para não gastar um dispositivo por execução.
import fs from 'node:fs'
import { expect, test } from '@playwright/test'

const email = process.env.E2E_EMAIL
const palavraPasse = process.env.E2E_PALAVRA_PASSE
const ESTADO = 'e2e/.estado.json'

test.skip(!email || !palavraPasse, 'Defina E2E_EMAIL e E2E_PALAVRA_PASSE de uma conta de teste.')
// um só navegador (computador) para usar uma só vaga de dispositivo
test.skip(({ isMobile }) => isMobile, 'Só no computador.')
test.use({ storageState: fs.existsSync(ESTADO) ? ESTADO : undefined })

test('entrar e percorrer as áreas principais', async ({ page, context }) => {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))

  await test.step('entrar', async () => {
    await page.goto('app')
    if (/\/login/.test(page.url())) {
      await page.getByPlaceholder('nome@instituicao.co.mz').fill(email!)
      await page.getByPlaceholder('Introduza a sua palavra-passe').fill(palavraPasse!)
      await page.getByRole('button', { name: 'Entrar no portal' }).click()
    }
    await page.waitForURL(/\/phakiti\/(app|dispositivo)/)
    if (/\/dispositivo/.test(page.url())) {
      await page.getByLabel('Nome do dispositivo').fill('Teste automático (Playwright)')
      await page.getByRole('button', { name: 'Registar dispositivo' }).click()
    }
    await page.waitForURL(/\/phakiti\/app/)
    await expect(page.locator('h1').first()).toBeVisible()
  })

  const areas: [string, string | RegExp][] = [
    ['app/clientes', 'Clientes'],
    ['app/grupos', /Grupos/],
    ['app/emprestimos', 'Empréstimos'],
    ['app/emprestimos/simulador', 'Simulador de crédito'],
    ['app/pagamentos', /Pagamentos/],
    ['app/cobranca', /Cobrança/],
    ['app/relatorios', /Relatórios/],
    ['app/suporte', /Suporte/],
    ['app/conta', 'A minha conta'],
  ]
  for (const [rota, titulo] of areas) {
    await test.step(rota, async () => {
      await page.goto(rota)
      await expect(page).toHaveURL(new RegExp(`/phakiti/${rota}`))
      await expect(page.getByRole('heading', { name: titulo }).first()).toBeVisible()
    })
  }

  await context.storageState({ path: ESTADO, indexedDB: true })
  expect(erros).toEqual([])
})
