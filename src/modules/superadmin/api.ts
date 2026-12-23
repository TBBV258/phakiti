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

// ---------------------------------------------------------------------------
// Fase 8: métricas, pagamentos de licença, dispositivos e avisos
// ---------------------------------------------------------------------------

export interface MetricasSA {
  instituicoes: { total: number; activas: number; suspensas: number; encerradas: number; novas_30d: number }
  utilizadores: { total: number; activos: number; com_acesso_7d: number; com_acesso_30d: number }
  licencas: { trial: number; activas: number; expiradas: number; suspensas: number; trial_a_terminar_7d: number; activas_a_terminar_30d: number }
  receita: { mes_actual: string | number; ultimos_12m: string | number; pendente_valor: string | number; pendentes: number; por_mes: { mes: string; valor: string | number }[] }
  tickets: { abertos: number; aguarda_cliente: number; urgentes: number }
  dispositivos: { activos: number; pendentes: number }
  carteira: { emprestimos_activos: number; capital_desembolsado_activo: string | number; clientes: number }
}

export function useMetricasSA() {
  return useQuery({
    queryKey: ['superadmin', 'metricas'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('sa_metricas')
      if (error) throw erroBD(error)
      return data as MetricasSA
    },
  })
}

export interface PagamentoLicencaSA {
  id: string
  instituicao_id: string
  instituicao_nome: string
  utilizadores: string[]
  meses: number
  valor: string | number
  metodo: 'mpesa' | 'emola' | 'mkesh' | 'transferencia' | 'deposito' | 'outro'
  referencia: string | null
  data_pagamento: string
  comprovativo_path: string
  nome_ficheiro: string | null
  observacoes: string | null
  estado: 'pendente' | 'aprovado' | 'rejeitado'
  motivo_rejeicao: string | null
  decidido_em: string | null
  criado_em: string
}

export function usePagamentosLicencaSA() {
  return useQuery({
    queryKey: ['superadmin', 'pagamentos'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('sa_pagamentos_licenca', { p_estado: null })
      if (error) throw erroBD(error)
      return (data ?? []) as PagamentoLicencaSA[]
    },
  })
}

export function useDecidirPagamentoLicenca() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { id: string; aprovar: boolean; motivo?: string }) => {
      const { error } = await supabase.rpc('sa_decidir_pagamento_licenca', {
        p_id: p.id,
        p_aprovar: p.aprovar,
        p_motivo: p.motivo?.trim() || null,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  })
}

export interface DispositivoSA {
  id: string
  user_id: string
  tipo: 'pc' | 'telemovel' | 'tablet'
  nome: string | null
  estado: 'activo' | 'pendente' | 'revogado'
  registado_em: string
  ultimo_acesso: string | null
  perfil: { nome: string } | null
}

export function useDispositivosSA(instituicaoId: string | null) {
  return useQuery({
    queryKey: ['superadmin', 'dispositivos', instituicaoId],
    enabled: !!instituicaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dispositivos')
        .select('id, user_id, tipo, nome, estado, registado_em, ultimo_acesso, perfil:perfis!dispositivos_user_id_fkey(nome)')
        .eq('instituicao_id', instituicaoId!)
        .order('registado_em', { ascending: false })
      if (error) throw erroBD(error)
      return (data ?? []) as unknown as DispositivoSA[]
    },
  })
}

export function useLibertarDispositivo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { id: string; motivo: string }) => {
      const { error } = await supabase.rpc('sa_libertar_dispositivo', { p_dispositivo_id: p.id, p_motivo: p.motivo })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  })
}

export interface AvisoLicencaSA {
  id: string
  licenca_id: string
  dias_restantes: number
  canal: 'app' | 'email' | 'sms'
  enviado_em: string
}

export function useAvisosLicencaSA(instituicaoId: string | null) {
  return useQuery({
    queryKey: ['superadmin', 'avisos', instituicaoId],
    enabled: !!instituicaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('avisos_licenca')
        .select('id, licenca_id, dias_restantes, canal, enviado_em')
        .eq('instituicao_id', instituicaoId!)
        .order('enviado_em', { ascending: false })
        .limit(200)
      if (error) throw erroBD(error)
      return (data ?? []) as AvisoLicencaSA[]
    },
  })
}
