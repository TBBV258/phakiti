/**
 * Base local (IndexedDB via Dexie) para o modo offline (plano, secção 9).
 *
 * - outbox: operações feitas sem ligação, enviadas por ordem quando a ligação volta.
 * - consultas: cópia das consultas já abertas (TanStack Query), por utilizador.
 * - sessao: última validação online do perfil e da licença (tolerância offline).
 *
 * Os dados ficam só neste dispositivo, que é um dispositivo registado e aprovado.
 * Ao sair da conta apagam-se a cópia das consultas e a sessão; a outbox fica
 * guardada para não perder pagamentos ainda não enviados.
 */
import Dexie, { type Table } from 'dexie'
import type { Dispositivo, EstadoDispositivo, Instituicao, Licenca, Perfil } from '@/lib/tipos'

export type TipoOperacao = 'criar_cliente' | 'editar_cliente' | 'registar_pagamento' | 'documento_cliente'

export interface OperacaoPendente {
  /** uuid da operação; nos pagamentos é também a chave de idempotência */
  id: string
  tipo: TipoOperacao
  utilizador: string
  instituicao: string
  /** Texto curto para mostrar na lista (ex.: "Pagamento de 1 500,00 MT — EMP-2026-00001") */
  resumo: string
  dados: Record<string, unknown>
  ficheiro?: Blob
  nomeFicheiro?: string
  /** Caminho no Storage depois de carregado (evita carregar duas vezes) */
  caminhoCarregado?: string
  criadoEm: number
  tentativas: number
  estado: 'pendente' | 'erro'
  erro?: string
}

export interface ConsultasGuardadas {
  /** user_id */
  id: string
  guardadoEm: number
  estado: unknown
}

export interface SessaoGuardada {
  id: 'actual'
  userId: string
  validadoEm: number
  perfil: Perfil | null
  instituicao: Instituicao | null
  licenca: Licenca | null
  permissoes: string[]
  dispositivo: Pick<Dispositivo, 'id' | 'nome' | 'tipo' | 'estado'> | null
  estadoDispositivo: EstadoDispositivo | 'nao_registado'
}

class OfflineDB extends Dexie {
  outbox!: Table<OperacaoPendente, string>
  consultas!: Table<ConsultasGuardadas, string>
  sessao!: Table<SessaoGuardada, string>
  constructor() {
    super('phakiti_offline')
    this.version(1).stores({ outbox: 'id, utilizador, estado, criadoEm', consultas: 'id', sessao: 'id' })
  }
}

export const dbOffline = new OfflineDB()

/** Erro de rede (sem ligação, servidor inacessível) — por oposição a uma recusa do servidor */
export function semLigacao(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  if (typeof e === 'object' && e && 'name' in e && /RetryableFetch/.test(String((e as { name: unknown }).name))) return true
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e ?? '')
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|err_internet_disconnected|err_network/i.test(msg)
}

export async function limparDadosLocais() {
  await Promise.all([dbOffline.consultas.clear(), dbOffline.sessao.clear()])
}
