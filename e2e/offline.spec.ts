// Modo offline no navegador, com o Supabase simulado (nenhum dado real é tocado).
// A sessão é uma sessão fictícia guardada no navegador; os pedidos ao Supabase são
// respondidos por este ficheiro. A rede é cortada e reposta com context.setOffline.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SUPABASE = 'https://lhjcgccxtkgxyvsyfpqh.supabase.co'
const CHAVE_SESSAO = 'sb-lhjcgccxtkgxyvsyfpqh-auth-token'
const U = '11111111-1111-4111-8111-111111111111'
const INST = '22222222-2222-4222-8222-222222222222'
const DISP = '33333333-3333-4333-8333-333333333333'
const SESSAO_ID = '44444444-4444-4444-8444-444444444444'

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')

function sessaoFicticia() {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: U, role: 'authenticated', session_id: SESSAO_ID, exp, aud: 'authenticated' })}.assinatura`
  return {
    access_token: token,
    refresh_token: 'renovacao-ficticia',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    user: { id: U, aud: 'authenticated', role: 'authenticated', email: 'teste@exemplo.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }
}

interface Servidor {
  clientes: Record<string, unknown>[]
  /** POST /clientes recebidos (corpo), pela ordem */
  inserts: Record<string, unknown>[]
  /** Próximas respostas a POST /clientes: 'abortar' simula a rede a cair a meio */
  proximasInsert: ('ok' | 'abortar' | 'duplicado_pk' | 'bi_repetido')[]
  estadoDispositivo: 'activo' | 'revogado'
}

const PERMISSOES = ['clientes.ler', 'clientes.criar', 'clientes.editar', 'emprestimos.ler', 'pagamentos.ler', 'pagamentos.registar']

async function simularSupabase(context: BrowserContext): Promise<Servidor> {
  const s: Servidor = { clientes: [], inserts: [], proximasInsert: [], estadoDispositivo: 'activo' }
  await context.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const caminho = url.pathname
    const objecto = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const responder = (linhas: unknown[], estado = 200) =>
      objecto
        ? linhas.length
          ? route.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(linhas[0]) })
          : route.fulfill({ status: 406, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }) })
        : route.fulfill({
            status: estado,
            contentType: 'application/json',
            headers: { 'content-range': `0-${Math.max(linhas.length - 1, 0)}/${linhas.length}` },
            body: JSON.stringify(linhas),
          })

    if (caminho.startsWith('/auth/v1/')) {
      if (caminho.endsWith('/logout')) return route.fulfill({ status: 204, body: '' })
      if (caminho.endsWith('/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sessaoFicticia()) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sessaoFicticia().user) })
    }
    const tabela = caminho.replace('/rest/v1/', '')
    const metodo = req.method()

    if (tabela === 'perfis') return responder([{ user_id: U, instituicao_id: INST, nome: 'Utilizador de Teste', papel: 'admin', activo: true }])
    if (tabela === 'licencas') {
      return responder([{ id: 'lic-1', user_id: U, instituicao_id: INST, estado: 'activa', inicio: '2026-01-01T00:00:00Z', fim: '2099-01-01T00:00:00Z', trial_fim: '2026-02-01T00:00:00Z', limite_pc: 1, limite_telemovel: 2, limite_tablet: 1 }])
    }
    if (tabela === 'sessoes_dispositivo') {
      return responder([{ dispositivo_id: DISP, dispositivos: { id: DISP, nome: 'Navegador de teste', tipo: 'pc', estado: s.estadoDispositivo } }])
    }
    if (tabela === 'instituicoes') return responder([{ id: INST, nome: 'Instituição de Teste', estado: 'activa', configuracoes: {} }])
    if (tabela === 'papeis_permissoes') return responder(PERMISSOES.map((permissao) => ({ permissao })))

    if (tabela === 'clientes' && metodo === 'POST') {
      const corpo = req.postDataJSON() as Record<string, unknown>
      const accao = s.proximasInsert.shift() ?? 'ok'
      if (accao === 'abortar') {
        // o servidor recebeu e gravou, mas a resposta perdeu-se na rede
        s.inserts.push(corpo)
        if (!s.clientes.some((c) => c.id === corpo.id)) s.clientes.push({ ...corpo, criado_em: new Date().toISOString() })
        return route.abort('internetdisconnected')
      }
      s.inserts.push(corpo)
      if (accao === 'bi_repetido') {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "clientes_instituicao_bi_uidx"', details: null, hint: null }) })
      }
      if (accao === 'duplicado_pk' || s.clientes.some((c) => c.id === corpo.id)) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "clientes_pkey"', details: null, hint: null }) })
      }
      s.clientes.push({ ...corpo, criado_em: new Date().toISOString() })
      return responder([{ id: corpo.id }], 201)
    }
    if (tabela === 'clientes') return responder(s.clientes)
    if (tabela.startsWith('rpc/')) return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
    return responder([])
  })
  return s
}

async function entrar(page: Page) {
  await page.addInitScript(
    ([chave, valor]) => {
      if (!localStorage.getItem(chave)) localStorage.setItem(chave, valor)
    },
    [CHAVE_SESSAO, JSON.stringify(sessaoFicticia())] as const,
  )
  await page.goto('app/clientes')
  await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible()
  // a app fica instalada no navegador (service worker): é o que a deixa abrir sem rede
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible()
}

async function registarCliente(page: Page, nome: string) {
  await page.goto('app/clientes/novo')
  await page.locator('#nome').fill(nome)
  await page.locator('#bi_numero').fill('110100123456A')
  await page.locator('#telefone').fill('84 123 4567')
  await page.getByRole('button', { name: 'Registar cliente' }).click()
}

/** Abre o painel da ligação (canto superior) */
async function abrirPainel(page: Page) {
  await page.getByRole('button', { name: 'Estado da ligação e envios pendentes' }).click()
  return page.getByRole('dialog')
}

test.describe('modo offline', () => {
  test('cliente criado sem ligação fica guardado e é enviado uma só vez quando a ligação volta', async ({ page, context }) => {
    const s = await simularSupabase(context)
    await entrar(page)

    await context.setOffline(true)
    // navegação dentro da app (sem recarregar a página)
    await page.getByRole('link', { name: /Novo cliente/ }).first().click()
    await page.locator('#nome').fill('Ana Sem Rede')
    await page.locator('#bi_numero').fill('110100123456A')
    await page.locator('#telefone').fill('84 123 4567')
    await page.getByRole('button', { name: 'Registar cliente' }).click()

    await expect(page.getByText(/Sem ligação: o cliente ficou guardado neste dispositivo/)).toBeVisible()
    expect(s.inserts).toHaveLength(0)
    const painel = await abrirPainel(page)
    await expect(painel.getByText('Novo cliente: Ana Sem Rede')).toBeVisible()
    await expect(painel.getByRole('button', { name: 'Enviar agora' })).toBeDisabled()
    await page.keyboard.press('Escape')

    // a ligação volta: envia sozinho, sem o utilizador fazer nada
    await context.setOffline(false)
    await expect.poll(() => s.inserts.length).toBe(1)
    await expect(page.getByRole('button', { name: 'Estado da ligação e envios pendentes' })).toBeHidden()
    expect(s.clientes).toHaveLength(1)
    expect(s.clientes[0]).toMatchObject({ nome: 'Ana Sem Rede', bi_numero: '110100123456A' })
    // o id gerado no dispositivo é o id no servidor
    expect(typeof s.inserts[0].id).toBe('string')
  })

  test('a página reabre sem ligação, com a sessão e as operações por enviar', async ({ page, context }) => {
    const s = await simularSupabase(context)
    await entrar(page)

    await context.setOffline(true)
    // page.goto sem rede: a página é servida pelo service worker
    await registarCliente(page, 'Bento Reaberto')
    await expect(page.getByText(/Sem ligação: o cliente ficou guardado/)).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible()
    const painel = await abrirPainel(page)
    await expect(painel.getByRole('heading', { name: 'Sem ligação' })).toBeVisible()
    await expect(painel.getByText('Novo cliente: Bento Reaberto')).toBeVisible()
    await expect(painel.getByText(/a app funciona até 72 horas depois/)).toBeVisible()
    expect(s.inserts).toHaveLength(0)

    await page.keyboard.press('Escape')
    await context.setOffline(false)
    await expect.poll(() => s.clientes.length).toBe(1)
  })

  test('a rede cai a meio do envio: ao reenviar, o cliente não fica duplicado', async ({ page, context }) => {
    const s = await simularSupabase(context)
    await entrar(page)
    // o servidor grava o cliente, mas a resposta perde-se
    s.proximasInsert.push('abortar')
    await registarCliente(page, 'Carla Resposta Perdida')
    await expect(page.getByText(/ficou guardado neste dispositivo/)).toBeVisible()
    expect(s.clientes).toHaveLength(1)

    const painel = await abrirPainel(page)
    await painel.getByRole('button', { name: 'Enviar agora' }).click()
    await expect(painel.getByText('1 enviada(s).')).toBeVisible()
    await expect(painel.getByText('Nada por enviar.')).toBeVisible()
    // segunda tentativa chegou ao servidor com o mesmo id e foi reconhecida como já gravada
    expect(s.inserts).toHaveLength(2)
    expect(s.inserts[1].id).toBe(s.inserts[0].id)
    expect(s.clientes).toHaveLength(1)
  })

  test('recusa do servidor fica visível, com tentar de novo e descartar', async ({ page, context }) => {
    const s = await simularSupabase(context)
    await entrar(page)
    await context.setOffline(true)
    await registarCliente(page, 'Daniel BI Repetido')
    await expect(page.getByText(/ficou guardado neste dispositivo/)).toBeVisible()

    s.proximasInsert.push('bi_repetido')
    await context.setOffline(false)
    await expect.poll(() => s.inserts.length).toBe(1)

    const painel = await abrirPainel(page)
    await expect(painel.getByText(/Recusado pelo servidor:/)).toBeVisible()
    await expect(painel.getByRole('button', { name: 'Tentar de novo' })).toBeVisible()
    expect(s.clientes).toHaveLength(0)

    page.once('dialog', (d) => void d.accept())
    await painel.getByRole('button', { name: 'Descartar' }).click()
    await expect(painel.getByText('Nada por enviar.')).toBeVisible()
  })

  test('sair com operações por enviar pede confirmação e não as apaga', async ({ page, context }) => {
    await simularSupabase(context)
    await entrar(page)
    await context.setOffline(true)
    await registarCliente(page, 'Elisa Por Enviar')
    await expect(page.getByText(/ficou guardado neste dispositivo/)).toBeVisible()

    let aviso = ''
    page.once('dialog', (d) => {
      aviso = d.message()
      void d.dismiss()
    })
    // no telemóvel, o botão Sair está dentro do menu
    const menu = page.getByRole('button', { name: 'Abrir menu' })
    if (await menu.isVisible()) await menu.click()
    await page.getByRole('button', { name: 'Sair' }).locator('visible=true').first().click()
    await expect.poll(() => aviso).toContain('1 operação(ões) feitas sem ligação ainda por enviar')
    // cancelou: continua dentro da app, com a operação guardada
    if (await page.getByRole('dialog', { name: 'Menu' }).isVisible()) await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Estado da ligação e envios pendentes' })).toBeVisible()
    const n = await page.evaluate(
      () =>
        new Promise<number>((ok) => {
          const r = indexedDB.open('phakiti_offline')
          r.onsuccess = () => {
            const c = r.result.transaction('outbox').objectStore('outbox').count()
            c.onsuccess = () => ok(c.result)
          }
        }),
    )
    expect(n).toBe(1)
  })

  test('sem ligação há mais tempo do que a tolerância, a app pede para se ligar', async ({ page, context }) => {
    await simularSupabase(context)
    await entrar(page)
    // a última validação no servidor foi há 4 dias (tolerância: 72 h)
    await page.evaluate(
      () =>
        new Promise<void>((ok, falha) => {
          const r = indexedDB.open('phakiti_offline')
          r.onsuccess = () => {
            const t = r.result.transaction('sessao', 'readwrite')
            const st = t.objectStore('sessao')
            const g = st.get('actual')
            g.onsuccess = () => {
              st.put({ ...g.result, validadoEm: Date.now() - 4 * 24 * 3_600_000 })
              t.oncomplete = () => ok()
            }
            g.onerror = () => falha(g.error)
          }
        }),
    )
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByText('Está sem ligação há mais de 72 horas. Ligue-se à internet para validar a conta e a licença.')).toBeVisible()

    // com ligação, valida de novo e volta a entrar
    await context.setOffline(false)
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible()
  })

  test('dispositivo revogado no servidor: ao voltar a ligação, deixa de entrar', async ({ page, context }) => {
    const s = await simularSupabase(context)
    await entrar(page)
    await context.setOffline(true)
    s.estadoDispositivo = 'revogado'
    await context.setOffline(false)
    // a app valida a conta ao recuperar a ligação
    await expect(page).toHaveURL(/\/dispositivo/)
  })
})
