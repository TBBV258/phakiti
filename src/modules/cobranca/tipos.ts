// Tipos do módulo de cobrança (Fase 5)

// TODO(confirmar): classes de risco e limiares exigidos pelo Banco de Moçambique.
export type ClasseRisco = 'normal' | 'atencao' | 'risco' | 'perda'
export type EstadoCobranca = 'aberta' | 'em_curso' | 'resolvida' | 'cancelada'
export type TipoContacto = 'chamada' | 'sms' | 'whatsapp' | 'visita' | 'email' | 'outro'
export type ResultadoContacto =
  | 'sem_resposta'
  | 'promessa_pagamento'
  | 'pagou'
  | 'recusou'
  | 'contacto_errado'
  | 'cliente_ausente'
  | 'garantia_nao_encontrada'
  | 'mudou_morada'
  | 'negocio_fechado'
  | 'outro'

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
  cliente_ausente: 'Visita: cliente ausente',
  garantia_nao_encontrada: 'Visita: garantia não encontrada',
  mudou_morada: 'Visita: mudou de morada',
  negocio_fechado: 'Visita: negócio fechado',
  outro: 'Outro',
}

/** Número em formato internacional só com dígitos (para wa.me e tel:) */
export function telefoneDigitos(telefone: string): string {
  return telefone.replace(/\D/g, '')
}

// -----------------------------------------------------------------------------
// Acordos de pagamento
// -----------------------------------------------------------------------------
export type EstadoAcordo = 'activo' | 'cumprido' | 'incumprido' | 'cancelado'
export type PeriodicidadeAcordo = 'semanal' | 'quinzenal' | 'mensal'

export interface PrestacaoAcordo {
  id: string
  acordo_id: string
  /** 0 = entrada */
  numero: number
  data_vencimento: string
  valor: string
}

export interface AcordoPagamento {
  id: string
  emprestimo_id: string
  cobranca_id: string | null
  estado: EstadoAcordo
  valor_acordado: string
  entrada: string
  numero_prestacoes: number
  periodicidade: PeriodicidadeAcordo
  suspender_mora: boolean
  dias_tolerancia: number
  observacoes: string | null
  valor_pago: string
  exigido_ate_hoje: string
  proxima_data: string | null
  actualizado_em: string
  criado_por: string | null
  criado_em: string
  fechado_em: string | null
  motivo_fecho: string | null
  prestacoes: PrestacaoAcordo[]
}

export const NOMES_ESTADO_ACORDO: Record<EstadoAcordo, string> = {
  activo: 'Em cumprimento',
  cumprido: 'Cumprido',
  incumprido: 'Incumprido',
  cancelado: 'Cancelado',
}

export const CORES_ESTADO_ACORDO: Record<EstadoAcordo, string> = {
  activo: 'bg-primary-soft text-primary-soft-foreground',
  cumprido: 'bg-primary-soft text-primary-soft-foreground',
  incumprido: 'bg-destructive/15 text-destructive',
  cancelado: 'bg-muted text-muted-foreground',
}

export const NOMES_PERIODICIDADE_ACORDO: Record<PeriodicidadeAcordo, string> = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
}

// -----------------------------------------------------------------------------
// Configuração (instituicoes.configuracoes.cobranca)
// -----------------------------------------------------------------------------
/** Limite legal da taxa anual de juros de mora (Aviso n.º 8/GBM/2021). TODO(confirmar) vigência. */
export const TAXA_MORA_MAXIMA = 0.02

export interface ConfiguracaoCobranca {
  taxa_mora_anual: number
  dias_carencia: number
  limiar_atencao: number
  limiar_risco: number
  limiar_perda: number
  acordo_max_prestacoes: number
  acordo_dias_tolerancia: number
  acordo_entrada_minima: number
}

export const CONFIGURACAO_COBRANCA_PADRAO: ConfiguracaoCobranca = {
  taxa_mora_anual: 0,
  dias_carencia: 0,
  limiar_atencao: 1,
  limiar_risco: 31,
  limiar_perda: 91,
  acordo_max_prestacoes: 12,
  acordo_dias_tolerancia: 3,
  acordo_entrada_minima: 0,
}

/** Lê a configuração gravada, com os valores por omissão do servidor */
export function lerConfiguracaoCobranca(configuracoes: Record<string, unknown> | undefined): ConfiguracaoCobranca {
  const c = (configuracoes?.cobranca ?? {}) as Partial<Record<keyof ConfiguracaoCobranca, unknown>>
  const r = { ...CONFIGURACAO_COBRANCA_PADRAO }
  for (const k of Object.keys(r) as (keyof ConfiguracaoCobranca)[]) {
    const v = Number(c[k])
    if (c[k] !== undefined && c[k] !== null && c[k] !== '' && Number.isFinite(v)) r[k] = v
  }
  return r
}
