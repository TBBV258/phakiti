/**
 * Cópia local das consultas: o que o utilizador já abriu fica disponível sem ligação.
 * Só se guardam consultas com êxito das áreas de consulta (não relatórios nem auditoria).
 */
import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query'
import { dbOffline } from './db'

const AREAS = new Set(['clientes', 'grupos', 'emprestimos', 'pagamentos', 'cobranca', 'dashboard'])
/** Cópias mais antigas do que isto não são repostas */
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000

export async function reporConsultas(qc: QueryClient, utilizador: string) {
  const g = await dbOffline.consultas.get(utilizador)
  if (!g || Date.now() - g.guardadoEm > VALIDADE_MS) return
  try {
    hydrate(qc, g.estado as Parameters<typeof hydrate>[1])
  } catch (e) {
    console.warn('Cópia local inválida; ignorada.', e)
    await dbOffline.consultas.delete(utilizador)
  }
}

export async function guardarConsultas(qc: QueryClient, utilizador: string) {
  const estado = dehydrate(qc, {
    shouldDehydrateQuery: (q) => q.state.status === 'success' && AREAS.has(String(q.queryKey[0])),
  })
  await dbOffline.consultas.put({ id: utilizador, guardadoEm: Date.now(), estado })
}

