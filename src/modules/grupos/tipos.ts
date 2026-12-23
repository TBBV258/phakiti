// Tipos dos grupos solidários (espelham supabase/migrations/*fase2*)

export type EstadoGrupo = 'em_formacao' | 'activo' | 'inactivo'
export type PapelMembroGrupo = 'representante' | 'secretario' | 'tesoureiro' | 'membro'
export type TipoDocumentoGrupo = 'acta_constituicao' | 'termo_solidario' | 'outro'

export interface Grupo {
  id: string
  instituicao_id: string
  nome: string
  data_constituicao: string | null
  local_reuniao: string | null
  periodicidade_reuniao: string | null
  responsabilidade_solidaria: boolean
  estado: EstadoGrupo
  observacoes: string | null
  criado_em: string
  actualizado_em: string
}

export interface GrupoMembro {
  grupo_id: string
  cliente_id: string
  papel: PapelMembroGrupo
  entrou_em: string
  clientes: { id: string; nome: string; bi_numero: string; telefone: string; estado: string } | null
}

export interface GrupoDocumento {
  id: string
  instituicao_id: string
  grupo_id: string
  tipo: TipoDocumentoGrupo
  descricao: string | null
  ficheiro_path: string
  nome_ficheiro: string
  mime_type: string
  tamanho_bytes: number
  data_documento: string | null
  verificado_por: string | null
  verificado_em: string | null
  criado_em: string
}

export const NOMES_ESTADO_GRUPO: Record<EstadoGrupo, string> = {
  em_formacao: 'Em formação',
  activo: 'Activo',
  inactivo: 'Inactivo',
}

export const CORES_ESTADO_GRUPO: Record<EstadoGrupo, string> = {
  em_formacao: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  activo: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  inactivo: 'bg-muted text-muted-foreground',
}

export const NOMES_PAPEL_MEMBRO: Record<PapelMembroGrupo, string> = {
  representante: 'Representante',
  secretario: 'Secretário(a)',
  tesoureiro: 'Tesoureiro(a)',
  membro: 'Membro',
}

export const NOMES_DOCUMENTO_GRUPO: Record<TipoDocumentoGrupo, string> = {
  acta_constituicao: 'Acta de constituição',
  termo_solidario: 'Termo de responsabilidade solidária',
  outro: 'Outro documento',
}

/** Mínimo de membros por omissão (configurável em configuracoes.grupo_min_membros). TODO(confirmar) */
export const GRUPO_MIN_MEMBROS_PADRAO = 3
