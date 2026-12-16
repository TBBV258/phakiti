// Tipos do módulo de cobrança (Fase 5)

// TODO(confirmar): classes de risco e limiares exigidos pelo Banco de Moçambique.
export type ClasseRisco = 'normal' | 'atencao' | 'risco' | 'perda'
export type EstadoCobranca = 'aberta' | 'em_curso' | 'resolvida' | 'cancelada'
export type TipoContacto = 'chamada' | 'sms' | 'whatsapp' | 'visita' | 'email' | 'outro'
export type ResultadoContacto = 'sem_resposta' | 'promessa_pagamento' | 'pagou' | 'recusou' | 'contacto_errado' | 'outro'

export interface SituacaoCredito {
  emprestimo_id: string
  dias_atraso: number
  prestacoes_em_atraso: number
  valor_em_atraso: string
  capital_em_divida: string
  mora_em_divida: string
  proximo_vencimento: string | null
  classe_risco: ClasseRisco
  actualizado_em: string
}

export interface Cobranca {
  id: string
  emprestimo_id: string
  estado: EstadoCobranca
  dias_atraso_inicial: number
  valor_em_atraso_inicial: string
  atribuida_a: string | null
  proxima_accao: string | null
  aberta_em: string
  fechada_em: string | null
  motivo_fecho: string | null
  emprestimo: {
    id: string
    numero: string | null
    cliente: { id: string; nome: string; telefone: string } | null
    grupo: { id: string; nome: string } | null
  } | null
}

export interface ContactoCobranca {
  id: string
  cobranca_id: string
  tipo: TipoContacto
  resultado: ResultadoContacto
  nota: string | null
  promessa_data: string | null
  promessa_valor: string | null
  criado_por: string | null
  criado_em: string
}

export const NOMES_CLASSE_RISCO: Record<ClasseRisco, string> = {
  normal: 'Normal',
  atencao: 'Atenção',
  risco: 'Risco',
  perda: 'Perda provável',
}

export const DESCRICAO_CLASSE_RISCO: Record<ClasseRisco, string> = {
  normal: 'Sem atraso',
  atencao: '1 a 30 dias de atraso',
  risco: '31 a 90 dias de atraso',
  perda: 'Mais de 90 dias de atraso',
}

export const CORES_CLASSE_RISCO: Record<ClasseRisco, string> = {
  normal: 'bg-primary-soft text-primary-soft-foreground',
  atencao: 'bg-dourado/20 text-foreground',
  risco: 'bg-warning/20 text-foreground',
  perda: 'bg-destructive/15 text-destructive',
}

export const CORES_BARRA_RISCO: Record<ClasseRisco, string> = {
  normal: 'bg-primary',
  atencao: 'bg-dourado',
  risco: 'bg-warning',
  perda: 'bg-destructive',
}

export const NOMES_ESTADO_COBRANCA: Record<EstadoCobranca, string> = {
  aberta: 'Por contactar',
  em_curso: 'Em curso',
  resolvida: 'Resolvida',
  cancelada: 'Cancelada',
}

export const NOMES_TIPO_CONTACTO: Record<TipoContacto, string> = {
  chamada: 'Chamada',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  visita: 'Visita',
  email: 'Email',
  outro: 'Outro',
}

export const NOMES_RESULTADO_CONTACTO: Record<ResultadoContacto, string> = {
  sem_resposta: 'Sem resposta',
  promessa_pagamento: 'Promessa de pagamento',
  pagou: 'Diz que já pagou',
  recusou: 'Recusou pagar',
  contacto_errado: 'Contacto errado',
  outro: 'Outro',
}

/** Número em formato internacional só com dígitos (para wa.me e tel:) */
export function telefoneDigitos(telefone: string): string {
  return telefone.replace(/\D/g, '')
}
