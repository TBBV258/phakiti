// Livro de reclamações (Aviso n.º 9/GBM/2020)
// TODO(confirmar): aplicação exacta do Aviso 9/2020 a operadores de microcrédito e
// se os prazos contam em dias de calendário (assumido) ou úteis.

export type EstadoReclamacao = 'registada' | 'prorrogada' | 'respondida'
export type CanalReclamacao = 'presencial' | 'telefone' | 'email' | 'whatsapp' | 'carta' | 'livro_fisico' | 'outro'
export type CategoriaReclamacao =
  | 'atendimento'
  | 'juros_encargos'
  | 'cobranca'
  | 'pagamentos'
  | 'contrato'
  | 'dados_pessoais'
  | 'garantias'
  | 'outro'

export interface Reclamacao {
  id: string
  instituicao_id: string
  numero: string
  reclamante_nome: string
  reclamante_identificacao: string
  reclamante_nacionalidade: string
  reclamante_endereco: string
  reclamante_contacto: string
  cliente_id: string | null
  emprestimo_id: string | null
  canal: CanalReclamacao
  categoria: CategoriaReclamacao
  conteudo: string
  recebida_em: string
  confirmada_pelo_reclamante: boolean
  estado: EstadoReclamacao
  prazo_resposta: string
  prorrogada_em: string | null
  motivo_prorrogacao: string | null
  resposta: string | null
  procedente: boolean | null
  causa: string | null
  medidas: string | null
  respondida_em: string | null
  respondida_por: string | null
  registada_por: string | null
  criado_em: string
  emprestimo?: { numero: string | null } | null
}

export const PRAZO_RESPOSTA_DIAS = 30
export const PRORROGACAO_DIAS = 10
/** Começa a alertar quando faltam estes dias para o fim do prazo */
export const DIAS_ALERTA = 7

export const NOMES_ESTADO_RECLAMACAO: Record<EstadoReclamacao, string> = {
  registada: 'Em prazo',
  prorrogada: 'Prorrogada',
  respondida: 'Respondida',
}

export const NOMES_CANAL: Record<CanalReclamacao, string> = {
  presencial: 'Presencial (balcão)',
  telefone: 'Telefone',
  email: 'Email',
  whatsapp: 'WhatsApp',
  carta: 'Carta',
  livro_fisico: 'Livro de reclamações físico',
  outro: 'Outro',
}

export const NOMES_CATEGORIA: Record<CategoriaReclamacao, string> = {
  atendimento: 'Atendimento',
  juros_encargos: 'Juros e encargos',
  cobranca: 'Cobrança',
  pagamentos: 'Pagamentos e recibos',
  contrato: 'Contrato de crédito',
  dados_pessoais: 'Dados pessoais',
  garantias: 'Garantias',
  outro: 'Outro',
}

/** Dias que faltam para o fim do prazo (negativo = prazo ultrapassado) */
export function diasParaPrazo(prazo: string, hoje = new Date()): number {
  const fim = new Date(`${prazo}T00:00:00`)
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((fim.getTime() - h.getTime()) / 86_400_000)
}

export type SituacaoPrazo = 'respondida' | 'fora_prazo' | 'alerta' | 'em_prazo'

export function situacaoPrazo(r: Pick<Reclamacao, 'estado' | 'prazo_resposta'>): SituacaoPrazo {
  if (r.estado === 'respondida') return 'respondida'
  const d = diasParaPrazo(r.prazo_resposta)
  if (d < 0) return 'fora_prazo'
  if (d <= DIAS_ALERTA) return 'alerta'
  return 'em_prazo'
}

export const CORES_PRAZO: Record<SituacaoPrazo, string> = {
  respondida: 'bg-primary-soft text-primary',
  em_prazo: 'bg-muted text-foreground',
  alerta: 'bg-warning/15 text-warning',
  fora_prazo: 'bg-destructive/10 text-destructive',
}

export function textoPrazo(r: Pick<Reclamacao, 'estado' | 'prazo_resposta' | 'respondida_em'>): string {
  if (r.estado === 'respondida') return 'Respondida'
  const d = diasParaPrazo(r.prazo_resposta)
  if (d < 0) return `Prazo ultrapassado há ${-d} dia(s)`
  if (d === 0) return 'Prazo termina hoje'
  return `Faltam ${d} dia(s)`
}

export interface RelatorioMensalReclamacoes {
  periodo: string
  pendentes_inicio: number
  recebidas: number
  respondidas: number
  respondidas_no_prazo: number
  respondidas_fora_prazo: number
  procedentes: number
  improcedentes: number
  prorrogadas: number
  pendentes_fim: number
  pendentes_fora_prazo: number
  tempo_medio_dias: number | null
  por_categoria: { categoria: CategoriaReclamacao; quantidade: number }[]
  por_canal: { canal: CanalReclamacao; quantidade: number }[]
  causas: { numero: string; categoria: CategoriaReclamacao; procedente: boolean; causa: string | null; medidas: string | null }[]
}
