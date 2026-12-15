export type EstadoPagamento = 'pendente' | 'confirmado' | 'estornado'

export interface Pagamento {
  id: string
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
  emprestimo?: {
    id: string
    numero: string | null
    cliente?: { id: string; nome: string } | null
    grupo?: { id: string; nome: string } | null
  } | null
}
