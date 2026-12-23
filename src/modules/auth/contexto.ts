import React from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Dispositivo, EstadoDispositivo, Instituicao, Licenca, Perfil } from '@/lib/tipos'

export interface EstadoAuth {
  carregando: boolean
  sessao: Session | null
  perfil: Perfil | null
  instituicao: Instituicao | null
  licenca: Licenca | null
  permissoes: Set<string>
  /** Dispositivo ligado à sessão actual (via sessoes_dispositivo) */
  dispositivo: Pick<Dispositivo, 'id' | 'nome' | 'tipo' | 'estado'> | null
  estadoDispositivo: EstadoDispositivo | 'nao_registado'
  erro: string | null
  /** Sem ligação: os dados vêm da última validação online guardada no dispositivo */
  offline: boolean
  /** Quando o perfil e a licença foram validados no servidor pela última vez (ms) */
  validadoEm: number | null
  /** Sem ligação e sem validação recente: a app pede ligação */
  bloqueioOffline: string | null
}

export interface ContextoAuth extends EstadoAuth {
  /** Licença e instituição permitem novas operações (senão a app fica só de leitura) */
  podeOperar: boolean
  /** Permissão do perfil; as de escrita só contam se podeOperar */
  tem: (permissao: string) => boolean
  recarregar: () => Promise<void>
  sair: () => Promise<void>
}

export const AuthContext = React.createContext<ContextoAuth | null>(null)

export function useAuth(): ContextoAuth {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth tem de ser usado dentro de <AuthProvider />')
  return ctx
}
