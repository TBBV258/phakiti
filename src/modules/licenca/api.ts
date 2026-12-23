// Licenças da instituição e pagamentos de licença (com comprovativo).
// O administrador submete; o Super Admin aprova (activa/prolonga) ou rejeita.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { carregarFicheiro, limparFicheiro } from '@/lib/documentos'
import type { Papel } from '@/lib/tipos'

export type EstadoPagamentoLicenca = 'pendente' | 'aprovado' | 'rejeitado'
export type MetodoPagamentoLicenca = 'mpesa' | 'emola' | 'mkesh' | 'transferencia' | 'deposito' | 'outro'

// TODO(confirmar): meios de pagamento aceites pelo Phakiti
export const NOMES_METODO_LICENCA: Record<MetodoPagamentoLicenca, string> = {
  mpesa: 'M-Pesa',
  emola: 'e-Mola',
  mkesh: 'mKesh',
  transferencia: 'Transferência bancária',
  deposito: 'Depósito bancário',
  outro: 'Outro',
}
export const NOMES_ESTADO_PAGAMENTO_LICENCA: Record<EstadoPagamentoLicenca, string> = {
  pendente: 'Em verificação',
  aprovado: 'Aprovado',
  rejeitado: 'Rejeitado',
}
export const CORES_ESTADO_PAGAMENTO_LICENCA: Record<EstadoPagamentoLicenca, string> = {
  pendente: 'bg-dourado/20 text-foreground',
  aprovado: 'bg-primary-soft text-primary-soft-foreground',
  rejeitado: 'bg-destructive/15 text-destructive',
}

export interface LicencaUtilizador {
  id: string
  user_id: string
  estado: 'trial' | 'activa' | 'expirada' | 'suspensa'
  fim: string | null
  trial_fim: string
  perfil: { nome: string; papel: Papel; activo: boolean } | null
}

export interface PagamentoLicenca {
  id: string
  licencas: string[]
  meses: number
  valor: string | number
  metodo: MetodoPagamentoLicenca
  referencia: string | null
  data_pagamento: string
  comprovativo_path: string
  nome_ficheiro: string | null
  observacoes: string | null
  estado: EstadoPagamentoLicenca
  motivo_rejeicao: string | null
  decidido_em: string | null
  criado_em: string
}

const CHAVE = ['licenca-instituicao'] as const

export function useLicencasInstituicao(instituicaoId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, 'licencas', instituicaoId],
    enabled: !!instituicaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('licencas')
        .select('id, user_id, estado, fim, trial_fim, perfil:perfis(nome, papel, activo)')
        .eq('instituicao_id', instituicaoId!)
        .order('criado_em')
      if (error) throw erroBD(error)
      return (data ?? []) as unknown as LicencaUtilizador[]
    },
  })
}

export function usePagamentosLicenca(instituicaoId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, 'pagamentos', instituicaoId],
    enabled: !!instituicaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pagamentos_licenca')
        .select('id, licencas, meses, valor, metodo, referencia, data_pagamento, comprovativo_path, nome_ficheiro, observacoes, estado, motivo_rejeicao, decidido_em, criado_em')
        .eq('instituicao_id', instituicaoId!)
        .order('criado_em', { ascending: false })
      if (error) throw erroBD(error)
      return (data ?? []) as PagamentoLicenca[]
    },
  })
}

export function useSubmeterPagamentoLicenca(instituicaoId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: {
      licencas: string[]
      meses: number
      valor: string // já validado e com 2 casas decimais
      metodo: MetodoPagamentoLicenca
      referencia: string
      dataPagamento: string
      observacoes: string
      ficheiro: File
    }) => {
      if (!instituicaoId) throw new Error('Instituição desconhecida.')
      const id = crypto.randomUUID()
      const caminho = await carregarFicheiro(instituicaoId, 'licencas', id, p.ficheiro)
      const { error } = await supabase.rpc('submeter_pagamento_licenca', {
        p_id: id,
        p_licencas: p.licencas,
        p_meses: p.meses,
        p_valor: p.valor,
        p_metodo: p.metodo,
        p_referencia: p.referencia,
        p_data_pagamento: p.dataPagamento,
        p_comprovativo_path: caminho,
        p_nome_ficheiro: p.ficheiro.name,
        p_observacoes: p.observacoes,
      })
      if (error) {
        await limparFicheiro(caminho)
        throw erroBD(error)
      }
      return id
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}
