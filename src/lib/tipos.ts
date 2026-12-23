// Tipos das tabelas da Fase 1 (espelham supabase/migrations/*fase1*)

export type Papel =
  | 'admin'
  | 'gestor'
  | 'oficial'
  | 'caixa'
  | 'contabilista'
  | 'auditor'
  | 'reclamacoes'
  | 'super_admin'

export type EstadoLicenca = 'trial' | 'activa' | 'expirada' | 'suspensa'
export type TipoDispositivo = 'pc' | 'telemovel' | 'tablet'
export type EstadoDispositivo = 'activo' | 'pendente' | 'revogado'

export interface Instituicao {
  id: string
  nome: string
  nuit: string | null
  nr_registo_bm: string | null
  morada: string | null
  contacto: string | null
  estado: 'activa' | 'suspensa' | 'encerrada'
  configuracoes: { aprovacao_dispositivos?: boolean } & Record<string, unknown>
}

export interface Perfil {
  user_id: string
  instituicao_id: string | null
  nome: string
  papel: Papel
  activo: boolean
}

export interface Licenca {
  id: string
  user_id: string
  instituicao_id: string
  estado: EstadoLicenca
  inicio: string
  fim: string | null
  trial_fim: string
  limite_pc: number
  limite_telemovel: number
  limite_tablet: number
}

export interface Dispositivo {
  id: string
  user_id: string
  instituicao_id: string | null
  tipo: TipoDispositivo
  nome: string
  estado: EstadoDispositivo
  registado_em: string
  ultimo_acesso: string | null
}

export const NOMES_PAPEL: Record<Papel, string> = {
  admin: 'Administrador',
  gestor: 'Gestor de crédito',
  oficial: 'Oficial de crédito',
  caixa: 'Caixa / Tesouraria',
  contabilista: 'Contabilista',
  auditor: 'Auditor',
  reclamacoes: 'Reclamações',
  super_admin: 'Super Admin',
}

export const NOMES_TIPO_DISPOSITIVO: Record<TipoDispositivo, string> = {
  pc: 'PC',
  telemovel: 'Telemóvel',
  tablet: 'Tablet',
}
