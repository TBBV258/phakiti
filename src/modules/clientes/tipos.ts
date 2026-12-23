// Tipos da Fase 2 (espelham supabase/migrations/*fase2_clientes_grupos.sql)

export type EstadoCliente = 'activo' | 'inactivo' | 'bloqueado'
export type EstadoCivil = 'solteiro' | 'casado' | 'uniao_facto' | 'divorciado' | 'viuvo'
export type Genero = 'feminino' | 'masculino'
export type RiscoCliente = 'baixo' | 'medio' | 'alto'
export type TipoDocumentoCliente =
  | 'bi'
  | 'nuit'
  | 'declaracao_bairro'
  | 'registo_criminal'
  | 'prova_bens'
  | 'comprovativo_rendimento'
  | 'outro'

export interface Cliente {
  id: string
  instituicao_id: string
  nome: string
  genero: Genero | null
  data_nascimento: string | null
  estado_civil: EstadoCivil | null
  bi_numero: string
  bi_validade: string | null
  nuit: string | null
  telefone: string
  telefone_alternativo: string | null
  email: string | null
  provincia: string | null
  distrito: string | null
  bairro: string | null
  morada: string | null
  actividade: string | null
  local_trabalho: string | null
  /** numeric(18,2) — representar sempre como texto; usar Decimal */
  rendimento_declarado: string | null
  risco_cliente: RiscoCliente
  estado: EstadoCliente
  observacoes: string | null
  criado_em: string
  actualizado_em: string
}

export interface DocumentoBase {
  id: string
  instituicao_id: string
  descricao: string | null
  ficheiro_path: string
  nome_ficheiro: string
  mime_type: string
  tamanho_bytes: number
  verificado_por: string | null
  verificado_em: string | null
  carregado_por: string | null
  criado_em: string
}

export interface ClienteDocumento extends DocumentoBase {
  cliente_id: string
  tipo: TipoDocumentoCliente
  validade: string | null
}

export interface ClienteReferencia {
  id: string
  cliente_id: string
  nome: string
  telefone: string
  relacao: string
  morada: string | null
  criado_em: string
}

export const NOMES_ESTADO_CLIENTE: Record<EstadoCliente, string> = {
  activo: 'Activo',
  inactivo: 'Inactivo',
  bloqueado: 'Bloqueado',
}

export const CORES_ESTADO_CLIENTE: Record<EstadoCliente, string> = {
  activo: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  inactivo: 'bg-muted text-muted-foreground',
  bloqueado: 'bg-destructive/15 text-destructive',
}

export const NOMES_ESTADO_CIVIL: Record<EstadoCivil, string> = {
  solteiro: 'Solteiro(a)',
  casado: 'Casado(a)',
  uniao_facto: 'União de facto',
  divorciado: 'Divorciado(a)',
  viuvo: 'Viúvo(a)',
}

export const NOMES_GENERO: Record<Genero, string> = { feminino: 'Feminino', masculino: 'Masculino' }

export const NOMES_RISCO: Record<RiscoCliente, string> = { baixo: 'Baixo', medio: 'Médio', alto: 'Alto' }

export const CORES_RISCO: Record<RiscoCliente, string> = {
  baixo: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  medio: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  alto: 'bg-destructive/15 text-destructive',
}

export const NOMES_DOCUMENTO_CLIENTE: Record<TipoDocumentoCliente, string> = {
  bi: 'Bilhete de Identidade',
  nuit: 'Cartão/Declaração de NUIT',
  declaracao_bairro: 'Declaração do bairro',
  registo_criminal: 'Registo criminal',
  prova_bens: 'Prova de pertença dos bens',
  comprovativo_rendimento: 'Comprovativo de rendimento',
  outro: 'Outro documento',
}

/** Documentos com validade (pede-se a data ao carregar) */
export const DOCUMENTOS_COM_VALIDADE: TipoDocumentoCliente[] = ['bi', 'registo_criminal', 'declaracao_bairro']

// Províncias de Moçambique
export const PROVINCIAS = [
  'Maputo Cidade',
  'Maputo Província',
  'Gaza',
  'Inhambane',
  'Sofala',
  'Manica',
  'Tete',
  'Zambézia',
  'Nampula',
  'Cabo Delgado',
  'Niassa',
] as const
