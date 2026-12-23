// Fila offline (Fase 7): envio por ordem, idempotência e paragem sem rede.
import 'fake-indexeddb/auto'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// --- ambiente de navegador mínimo -------------------------------------------
let online = true
beforeAll(() => {
  Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true })
  Object.defineProperty(globalThis.navigator, 'onLine', { get: () => online, configurable: true })
})

// --- Supabase simulado ---------------------------------------------------------
type Resposta = { data?: unknown; error: { message: string; code?: string } | null }
const respostas: { insert: Resposta[]; rpc: Resposta[] } = { insert: [], rpc: [] }
const chamadas: { tabela: string; op: string; valores: unknown }[] = []
const uploads: string[] = []
const removidos: string[] = []

vi.mock('@/lib/supabase', () => {
  const proxima = (fila: Resposta[]): Resposta => fila.shift() ?? { data: null, error: null }
  return {
    supabase: {
      from: (tabela: string) => ({
        insert: (valores: unknown) => {
          chamadas.push({ tabela, op: 'insert', valores })
          return Promise.resolve(proxima(respostas.insert))
        },
        update: (valores: unknown) => ({
          eq: () => ({
            select: () => ({
              single: () => {
                chamadas.push({ tabela, op: 'update', valores })
                return Promise.resolve(proxima(respostas.insert))
              },
            }),
          }),
        }),
        select: () => ({
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: { comprovativo_path: uploads.at(-1) }, error: null }) }),
        }),
      }),
      rpc: (nome: string, args: unknown) => {
        chamadas.push({ tabela: nome, op: 'rpc', valores: args })
        return Promise.resolve(proxima(respostas.rpc))
      },
      storage: {
        from: () => ({
          upload: (caminho: string) => {
            uploads.push(caminho)
            return Promise.resolve({ error: null })
          },
          remove: (caminhos: string[]) => {
            removidos.push(...caminhos)
            return Promise.resolve({ error: null })
          },
        }),
      },
    },
  }
})

const { enfileirar, sincronizar, operacoesDe } = await import('./fila')
const { dbOffline, semLigacao } = await import('./db')

const U = 'utilizador-1'
const INST = 'inst-1'
let n = 0
const novaOp = (tipo: 'criar_cliente' | 'registar_pagamento', extra: Record<string, unknown> = {}) => {
  n++
  return {
    id: `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
    tipo,
    utilizador: U,
    instituicao: INST,
    resumo: `${tipo} ${n}`,
    dados: tipo === 'criar_cliente'
      ? { nome: `Cliente ${n}`, bi_numero: '110100123456A', ...extra }
      : { emprestimoId: 'emp-1', valor: '100.00', dataPagamento: '2026-12-23', referencia: 'TRX', ...extra },
    ficheiro: tipo === 'registar_pagamento' ? new File(['x'], 'recibo.pdf', { type: 'application/pdf' }) : undefined,
  }
}

beforeEach(async () => {
  online = true
  respostas.insert = []
  respostas.rpc = []
  chamadas.length = 0
  uploads.length = 0
  removidos.length = 0
  await dbOffline.outbox.clear()
})
afterEach(() => vi.restoreAllMocks())

describe('semLigacao', () => {
  it('distingue falha de rede de recusa do servidor', () => {
    expect(semLigacao(new TypeError('Failed to fetch'))).toBe(true)
    expect(semLigacao({ message: 'NetworkError when attempting to fetch resource.' })).toBe(true)
    expect(semLigacao({ message: 'new row violates row-level security policy', code: '42501' })).toBe(false)
  })
  it('sem ligação no navegador, tudo conta como rede', () => {
    online = false
    expect(semLigacao({ message: 'qualquer coisa' })).toBe(true)
  })
})

describe('sincronizar', () => {
  it('envia por ordem de criação e esvazia a fila', async () => {
    await enfileirar(novaOp('criar_cliente'))
    await enfileirar(novaOp('criar_cliente'))
    const r = await sincronizar(U)
    expect(r).toEqual({ enviadas: 2, recusadas: 0, porEnviar: 0 })
    expect(chamadas.map((c) => (c.valores as { nome: string }).nome)).toEqual([`Cliente ${n - 1}`, `Cliente ${n}`])
  })

  it('usa o uuid da operação como id do cliente', async () => {
    const op = novaOp('criar_cliente')
    await enfileirar(op)
    await sincronizar(U)
    expect((chamadas[0].valores as { id: string }).id).toBe(op.id)
  })

  it('cliente que já tinha entrado (chave primária repetida) conta como enviado', async () => {
    respostas.insert.push({ error: { code: '23505', message: 'duplicate key value violates unique constraint "clientes_pkey"' } })
    await enfileirar(novaOp('criar_cliente'))
    expect(await sincronizar(U)).toEqual({ enviadas: 1, recusadas: 0, porEnviar: 0 })
  })

  it('BI repetido de outro cliente é recusa, não sucesso', async () => {
    respostas.insert.push({ error: { code: '23505', message: 'duplicate key value violates unique constraint "clientes_bi_uk"' } })
    await enfileirar(novaOp('criar_cliente'))
    const r = await sincronizar(U)
    expect(r).toEqual({ enviadas: 0, recusadas: 1, porEnviar: 1 })
    const [op] = await operacoesDe(U)
    expect(op.estado).toBe('erro')
    expect(op.erro).toBe('Já existe um cliente com este número de BI.')
  })

  it('pára no primeiro erro de rede e mantém o resto por enviar', async () => {
    respostas.insert.push({ error: null }, { error: { message: 'Failed to fetch' } })
    await enfileirar(novaOp('criar_cliente'))
    await enfileirar(novaOp('criar_cliente'))
    await enfileirar(novaOp('criar_cliente'))
    const r = await sincronizar(U)
    expect(r).toEqual({ enviadas: 1, recusadas: 0, porEnviar: 2 })
    expect(chamadas).toHaveLength(2)
    expect((await operacoesDe(U)).every((o) => o.estado === 'pendente')).toBe(true)
  })

  it('sem ligação não envia nada', async () => {
    online = false
    await enfileirar(novaOp('criar_cliente'))
    expect(await sincronizar(U)).toEqual({ enviadas: 0, recusadas: 0, porEnviar: 1 })
    expect(chamadas).toHaveLength(0)
  })

  it('só envia as operações do próprio utilizador', async () => {
    await enfileirar({ ...novaOp('criar_cliente'), utilizador: 'outro' })
    await enfileirar(novaOp('criar_cliente'))
    expect(await sincronizar(U)).toEqual({ enviadas: 1, recusadas: 0, porEnviar: 0 })
    expect(await operacoesDe('outro')).toHaveLength(1)
  })

  it('pagamento: carrega o comprovativo e usa o id da operação como chave de idempotência', async () => {
    const op = novaOp('registar_pagamento')
    respostas.rpc.push({ data: 'pag-1', error: null })
    await enfileirar(op)
    expect(await sincronizar(U)).toEqual({ enviadas: 1, recusadas: 0, porEnviar: 0 })
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatch(new RegExp(`^${INST}/pagamentos/emp-1/.+\\.pdf$`))
    const args = chamadas.find((c) => c.op === 'rpc')!.valores as Record<string, unknown>
    expect(args.p_chave_idempotencia).toBe(op.id)
    expect(args.p_comprovativo_path).toBe(uploads[0])
    expect(args.p_confirmar_duplicado).toBe(false)
  })

  it('pagamento: depois de uma falha de rede, o reenvio não carrega o ficheiro outra vez', async () => {
    respostas.rpc.push({ error: { message: 'Failed to fetch' } }, { data: 'pag-1', error: null })
    await enfileirar(novaOp('registar_pagamento'))
    expect((await sincronizar(U)).porEnviar).toBe(1)
    expect(await sincronizar(U)).toEqual({ enviadas: 1, recusadas: 0, porEnviar: 0 })
    expect(uploads).toHaveLength(1)
    const rpcs = chamadas.filter((c) => c.op === 'rpc').map((c) => (c.valores as { p_comprovativo_path: string }).p_comprovativo_path)
    expect(rpcs).toEqual([uploads[0], uploads[0]])
  })

  it('pagamento recusado pelo servidor fica com o motivo para o utilizador ver', async () => {
    respostas.rpc.push({ error: { code: 'P0001', message: 'Este comprovativo já foi usado noutro pagamento.' } })
    await enfileirar(novaOp('registar_pagamento'))
    expect(await sincronizar(U)).toEqual({ enviadas: 0, recusadas: 1, porEnviar: 1 })
    const [op] = await operacoesDe(U)
    expect(op.erro).toBe('Este comprovativo já foi usado noutro pagamento.')
  })
})
