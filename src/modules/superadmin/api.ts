import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import type { Papel } from '@/lib/tipos'

export type EstadoInstituicao = 'activa' | 'suspensa' | 'encerrada'
export type EstadoLicenca = 'trial' | 'activa' | 'expirada' | 'suspensa'

/** Linha devolvida por public.sa_instituicoes() (só totais, sem dados de clientes) */
export interface InstituicaoSA {
  id: string
  nome: string
  nuit: string | null
  nr_registo_bm: string | null
  morada: string | null
  contacto: string | null
  estado: EstadoInstituicao
  criado_em: string
  utilizadores: number
  utilizadores_activos: number
  clientes: number
  emprestimos_activos: number
  capital_activo: string | number
  licencas_trial: number
  licencas_activas: number
  licencas_inactivas: number
  proximo_fim_licenca: string | null
  ultimo_acesso: string | null
}

export interface LicencaSA {
  id: string
  user_id: string
  estado: EstadoLicenca
  inicio: string
  fim: string | null
  trial_fim: string
  limite_pc: number
  limite_telemovel: number
  limite_tablet: number
  perfil: { nome: string; papel: Papel; activo: boolean } | null
}

export const CHAVES_SA = {
  instituicoes: ['superadmin', 'instituicoes'] as const,
  licencas: (id: string) => ['superadmin', 'licencas', id] as const,
}

export function useInstituicoesSA() {
  return useQuery({
    queryKey: CHAVES_SA.instituicoes,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('sa_instituicoes')
      if (error) throw erroBD(error)
      return (data ?? []) as InstituicaoSA[]
    },
  })
}

export function useLicencasSA(instituicaoId: string | null) {
  return useQuery({
    queryKey: CHAVES_SA.licencas(instituicaoId ?? ''),
    enabled: !!instituicaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('licencas')
        .select('id, user_id, estado, inicio, fim, trial_fim, limite_pc, limite_telemovel, limite_tablet, perfil:perfis(nome, papel, activo)')
        .eq('instituicao_id', instituicaoId!)
        .order('criado_em')
      if (error) throw erroBD(error)
      return (data ?? []) as unknown as LicencaSA[]
    },
  })
}

export function useDefinirEstadoInstituicao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { id: string; estado: EstadoInstituicao; motivo: string }) => {
      const { error } = await supabase.rpc('sa_definir_estado_instituicao', {
        p_instituicao_id: p.id,
        p_estado: p.estado,
        p_motivo: p.motivo.trim() || null,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_SA.instituicoes }),
  })
}

export function useActualizarLicenca(instituicaoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { id: string; estado: EstadoLicenca; fim?: string | null; trialFim?: string | null }) => {
      const { error } = await supabase.rpc('sa_actualizar_licenca', {
        p_licenca_id: p.id,
        p_estado: p.estado,
        p_fim: p.fim ?? null,
        p_trial_fim: p.trialFim ?? null,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVES_SA.licencas(instituicaoId) })
      qc.invalidateQueries({ queryKey: CHAVES_SA.instituicoes })
    },
  })
}
