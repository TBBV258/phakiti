export type EstadoPagamento = 'pendente' | 'confirmado' | 'estornado'

export interface ReciboResumo {
  numero: string
  emitido_em: string
}

export const NOMES_ESTADO_PAGAMENTO: Record<EstadoPagamento, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  estornado: 'Estornado',
}

export function reciboDe(p: Pagamento): ReciboResumo | null {
  if (!p.recibo) return null
  return Array.isArray(p.recibo) ? (p.recibo[0] ?? null) : p.recibo
}

export interface Pagamento {
  id: string
  tipo: 'normal' | 'estorno'
  emprestimo_id: string
  valor: string
  data_pagamento: string
  estado: EstadoPagamento
  referencia_externa: string | null
  comprovativo_path: string | null
  nome_ficheiro: string | null
  criado_em: string
  confirmado_em: string | null
  motivo_estorno: string | null
  pagamento_original_id: string | null
  /** Recibo emitido na confirmação (o PostgREST pode devolver lista ou objecto) */
  recibo?: ReciboResumo | ReciboResumo[] | null
  emprestimo?: {
    id: string
    numero: string | null
    cliente?: { id: string; nome: string } | null
    grupo?: { id: string; nome: string } | null
  } | null
}
