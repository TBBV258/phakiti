// Acesso a dados do livro de reclamações (escrita só por funções no Supabase)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import type {
  CanalReclamacao,
  CategoriaReclamacao,
  Reclamacao,
  RelatorioMensalReclamacoes,
} from './tipos'

export const CHAVES_RECLAMACOES = {
  tudo: ['reclamacoes'] as const,
  lista: ['reclamacoes', 'lista'] as const,
  mensal: (ano: number, mes: number) => ['reclamacoes', 'mensal', ano, mes] as const,
}

export class ReclamacoesSemMigracao extends Error {
  constructor() {
    super('O livro de reclamações precisa da migração 20261217100000_fase6_reclamacoes.sql aplicada no Supabase.')
  }
}
const semMigracao = (e: { code?: string }) => ['PGRST202', 'PGRST205', '42P01', '42883'].includes(e.code ?? '')

export function useReclamacoes() {
  return useQuery({
    queryKey: CHAVES_RECLAMACOES.lista,
    retry: (n, e) => !(e instanceof ReclamacoesSemMigracao) && n < 2,
    queryFn: async (): Promise<Reclamacao[]> => {
      const { data, error } = await supabase
        .from('reclamacoes')
        .select('*, emprestimo:emprestimos(numero)')
        .order('recebida_em', { ascending: false })
        .limit(1000)
      if (error) throw semMigracao(error) ? new ReclamacoesSemMigracao() : erroBD(error)
      return (data ?? []) as unknown as Reclamacao[]
    },
  })
}

export interface NovaReclamacao {
  id: string
  nome: string
  identificacao: string
  nacionalidade: string
  endereco: string
  contacto: string
  canal: CanalReclamacao
  categoria: CategoriaReclamacao
  conteudo: string
  recebidaEm: string
  confirmada: boolean
  clienteId: string | null
  emprestimoId: string | null
}

export function useRegistarReclamacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (r: NovaReclamacao) => {
      const { data, error } = await supabase.rpc('registar_reclamacao', {
        p_id: r.id,
        p_reclamante_nome: r.nome,
        p_reclamante_identificacao: r.identificacao,
        p_reclamante_nacionalidade: r.nacionalidade,
        p_reclamante_endereco: r.endereco,
        p_reclamante_contacto: r.contacto,
        p_canal: r.canal,
        p_categoria: r.categoria,
        p_conteudo: r.conteudo,
        p_recebida_em: r.recebidaEm,
        p_confirmada: r.confirmada,
        p_cliente_id: r.clienteId,
        p_emprestimo_id: r.emprestimoId,
      })
      if (error) throw erroBD(error)
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_RECLAMACOES.tudo }),
  })
}

export function useProrrogarReclamacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { error } = await supabase.rpc('prorrogar_reclamacao', { p_reclamacao_id: id, p_motivo: motivo })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_RECLAMACOES.tudo }),
  })
}

export function useResponderReclamacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (r: { id: string; resposta: string; procedente: boolean; causa: string; medidas: string }) => {
      const { error } = await supabase.rpc('responder_reclamacao', {
        p_reclamacao_id: r.id,
        p_resposta: r.resposta,
        p_procedente: r.procedente,
        p_causa: r.causa,
        p_medidas: r.medidas,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_RECLAMACOES.tudo }),
  })
}

export async function lerRelatorioMensal(ano: number, mes: number): Promise<RelatorioMensalReclamacoes> {
  const { data, error } = await supabase.rpc('relatorio_reclamacoes_mensal', { p_ano: ano, p_mes: mes })
  if (error) throw semMigracao(error) ? new ReclamacoesSemMigracao() : erroBD(error)
  return data as RelatorioMensalReclamacoes
}

export function useRelatorioMensal(ano: number, mes: number) {
  return useQuery({
    queryKey: CHAVES_RECLAMACOES.mensal(ano, mes),
    queryFn: () => lerRelatorioMensal(ano, mes),
  })
}

/** Procura de cliente para ligar a reclamação (opcional) */
export function useProcurarClientes(termo: string) {
  return useQuery({
    queryKey: ['reclamacoes', 'clientes', termo],
    enabled: termo.trim().length >= 3,
    queryFn: async () => {
      const t = termo.replace(/[%_,()\\*]/g, ' ').trim()
      const { data, error } = await supabase
        .from('clientes')
        .select('id, nome, bi_numero, telefone, morada, bairro, distrito')
        .or(`nome.ilike.*${t}*,bi_numero.ilike.*${t.toUpperCase()}*`)
        .order('nome')
        .limit(8)
      if (error) throw erroBD(error)
      return data as {
        id: string
        nome: string
        bi_numero: string | null
        telefone: string | null
        morada: string | null
        bairro: string | null
        distrito: string | null
      }[]
    },
  })
}
