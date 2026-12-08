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
  taxa_mensal: string | number
  prazo_min: number
  prazo_max: number
  montante_min: string | number
  montante_max: string | number
  exige_garantia: boolean
  criado_em: string
}

export interface Emprestimo {
  id: string
  instituicao_id: string
  numero: string | null
  cliente_id: string | null
  grupo_id: string | null
  produto_id: string
  valor_principal: string | number
  taxa_mensal: string | number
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
  aprovado_valor: string | number | null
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
  capital: string | number
  juros: string | number
  total: string | number
  saldo: string | number
}

export interface Aprovacao {
  id: string
  emprestimo_id: string
  estado: EstadoAprovacao
  decisao_por: string | null
  decisao_em: string | null
  observacoes: string | null
  valor_avaliado: string | number | null
  criado_em: string
}

export interface Garantia {
  id: string
  emprestimo_id: string
  tipo: TipoGarantia
  descricao: string
  valor_estimado: string | number | null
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
}
