export type MetodoAmortizacao = 'flat' | 'saldo_devedor' | 'price'
export type PeriodicidadePrestacao = 'semanal' | 'quinzenal' | 'mensal' | 'unico'
export type EstadoProduto = 'activo' | 'inactivo'
export type EstadoEmprestimo =
  | 'pedido'
  | 'em_analise'
  | 'aprovado'
  | 'rejeitado'
  | 'desembolsado'
  | 'activo'
  | 'liquidado'
  | 'cancelado'
  | 'abatido'
export type EstadoAprovacao = 'pendente' | 'aprovado' | 'rejeitado'
export type TipoGarantia =
  | 'pessoal'
  | 'solidaria'
  | 'fiador'
  | 'veiculo'
  | 'equipamento'
  | 'imovel'
  | 'processo_notarial'
  | 'outro'

export interface ProdutoCredito {
  id: string
  instituicao_id: string
  codigo: string
  nome: string
  descricao: string | null
  activo: EstadoProduto
  metodo_amortizacao: MetodoAmortizacao
  periodicidade: PeriodicidadePrestacao
  taxa_mensal: string
  prazo_min: number
  prazo_max: number
  montante_min: string
  montante_max: string
  exige_garantia: boolean
  predefinido: boolean
  criado_em: string
}

export interface Emprestimo {
  id: string
  instituicao_id: string
  numero: string | null
  cliente_id: string | null
  grupo_id: string | null
  produto_id: string
  valor_principal: string
  taxa_mensal: string
  metodo_amortizacao: MetodoAmortizacao
  periodicidade: PeriodicidadePrestacao
  prazo_prestacoes: number
  data_pedido: string
  data_primeiro_vencimento: string | null
  estado: EstadoEmprestimo
  finalidade: string | null
  observacoes: string | null
  aprovado_por: string | null
  aprovado_em: string | null
  aprovado_valor: string | null
  desembolsado_em: string | null
  criado_em: string
  produto?: ProdutoCredito
  cliente?: { id: string; nome: string; bi_numero: string } | null
  grupo?: { id: string; nome: string } | null
}

export interface Prestacao {
  id: string
  emprestimo_id: string
  numero: number
  data_vencimento: string
  capital: string
  juros: string
  total: string
  saldo: string
  /** Mora acumulada (Fase 5); 0 enquanto a cobrança não estiver activa */
  mora_devida?: string
  /** Renegociação que criou esta prestação */
  renegociacao_id?: string | null
  /** Renegociação que a substituiu (deixa de estar em dívida) */
  substituida_por?: string | null
  substituida_em?: string | null
}

export type TipoRenegociacao = 'prorrogacao' | 'reescalonamento' | 'reestruturacao' | 'perdao_parcial' | 'abate'
export type EstadoRenegociacao = 'proposta' | 'aprovada' | 'rejeitada'

export interface Renegociacao {
  id: string
  emprestimo_id: string
  tipo: TipoRenegociacao
  estado: EstadoRenegociacao
  observacoes: string | null
  nova_data_primeiro_vencimento: string | null
  novo_prazo_prestacoes: number | null
  nova_taxa_mensal: string | null
  valor_perdoado: string | null
  saldo_antes: string | null
  saldo_depois: string | null
  observacoes_decisao: string | null
  criado_por: string | null
  decidido_por: string | null
  decidido_em: string | null
  criado_em: string
}

// TODO(confirmar): designações e efeitos legais de cada tipo de renegociação.
export const NOMES_TIPO_RENEGOCIACAO: Record<TipoRenegociacao, string> = {
  prorrogacao: 'Prorrogação',
  reescalonamento: 'Reescalonamento',
  reestruturacao: 'Reestruturação',
  perdao_parcial: 'Perdão parcial',
  abate: 'Abate',
}

export const DESCRICAO_TIPO_RENEGOCIACAO: Record<TipoRenegociacao, string> = {
  prorrogacao: 'Adia as prestações em aberto para uma nova data, sem mudar os valores.',
  reescalonamento: 'Novo número de prestações para o valor em dívida, com a mesma taxa de juro.',
  reestruturacao: 'Novo número de prestações e nova taxa de juro para o valor em dívida.',
  perdao_parcial: 'Perdoa parte do valor em dívida (primeiro a mora, depois os juros e o capital).',
  abate: 'Retira o crédito da carteira activa por ser considerado incobrável.',
}

export const NOMES_ESTADO_RENEGOCIACAO: Record<EstadoRenegociacao, string> = {
  proposta: 'Por decidir',
  aprovada: 'Aprovada',
  rejeitada: 'Rejeitada',
}

export interface Aprovacao {
  id: string
  emprestimo_id: string
  estado: EstadoAprovacao
  decisao_por: string | null
  decisao_em: string | null
  observacoes: string | null
  valor_avaliado: string | null
  criado_em: string
}

export interface Garantia {
  id: string
  emprestimo_id: string
  tipo: TipoGarantia
  descricao: string
  valor_estimado: string | null
  estado: 'registada' | 'pendente' | 'libertada' | 'executada'
  ficheiro_path: string | null
  nome_ficheiro: string | null
  registo_referencia: string | null
  registado_em: string | null
  criado_em: string
}

export const NOMES_METODO: Record<MetodoAmortizacao, string> = {
  flat: 'Flat',
  saldo_devedor: 'Saldo devedor',
  price: 'Price',
}

export const NOMES_ESTADO_EMPRESTIMO: Record<EstadoEmprestimo, string> = {
  pedido: 'Pedido',
  em_analise: 'Em análise',
  aprovado: 'Aprovado',
  rejeitado: 'Rejeitado',
  desembolsado: 'Desembolsado',
  activo: 'Activo',
  liquidado: 'Liquidado',
  cancelado: 'Cancelado',
  abatido: 'Abatido',
}
