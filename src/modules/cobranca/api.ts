import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import type { Cobranca, ContactoCobranca, ResultadoContacto, SituacaoCredito, TipoContacto } from './tipos'

export const CHAVES_COBRANCA = {
  tudo: ['cobranca'] as const,
  lista: (abertas: boolean) => ['cobranca', 'lista', abertas] as const,
  situacoes: ['cobranca', 'situacoes'] as const,
  situacao: (emprestimoId: string) => ['cobranca', 'situacao', emprestimoId] as const,
  contactos: (cobrancaId: string) => ['cobranca', 'contactos', cobrancaId] as const,
  utilizadores: ['cobranca', 'utilizadores'] as const,
}

/** Erro de tabela/função em falta: a migração da Fase 5 ainda não foi aplicada */
export function semMigracao(erro: { code?: string } | null | undefined) {
  return !!erro && ['PGRST202', 'PGRST205', '42P01', '42883'].includes(erro.code ?? '')
}

export class MigracaoEmFalta extends Error {
  constructor() {
    super('O módulo de cobrança precisa da migração 20261216100000_fase5_cobranca.sql aplicada no Supabase.')
  }
}

export function useCobrancas(abertas: boolean) {
  return useQuery({
    queryKey: CHAVES_COBRANCA.lista(abertas),
    retry: (n, e) => !(e instanceof MigracaoEmFalta) && n < 2,
    queryFn: async () => {
      let q = supabase
        .from('cobrancas')
        .select('*, emprestimo:emprestimos(id, numero, cliente:clientes(id, nome, telefone), grupo:grupos(id, nome))')
        .order('aberta_em', { ascending: false })
        .limit(500)
      q = abertas ? q.in('estado', ['aberta', 'em_curso']) : q.in('estado', ['resolvida', 'cancelada'])
      const { data, error } = await q
      if (error) throw semMigracao(error) ? new MigracaoEmFalta() : erroBD(error)
      return (data ?? []) as unknown as Cobranca[]
    },
  })
}

export function useSituacoesCredito() {
  return useQuery({
    queryKey: CHAVES_COBRANCA.situacoes,
    retry: (n, e) => !(e instanceof MigracaoEmFalta) && n < 2,
    queryFn: async () => {
      const { data, error } = await supabase.from('situacao_credito').select('*').limit(5000)
      if (error) throw semMigracao(error) ? new MigracaoEmFalta() : erroBD(error)
      return new Map((data as SituacaoCredito[]).map((s) => [s.emprestimo_id, s]))
    },
  })
}

/** Situação de um empréstimo; null se ainda não foi calculada ou a migração não existe */
export function useSituacaoCredito(emprestimoId: string) {
  return useQuery({
    queryKey: CHAVES_COBRANCA.situacao(emprestimoId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('situacao_credito')
        .select('*')
        .eq('emprestimo_id', emprestimoId)
        .maybeSingle()
      if (error) {
        if (semMigracao(error)) return null
        throw erroBD(error)
      }
      return data as SituacaoCredito | null
    },
  })
}

export function useContactos(cobrancaId: string) {
  return useQuery({
    queryKey: CHAVES_COBRANCA.contactos(cobrancaId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cobranca_contactos')
        .select('*')
        .eq('cobranca_id', cobrancaId)
        .order('criado_em', { ascending: false })
      if (error) throw erroBD(error)
      return data as ContactoCobranca[]
    },
  })
}

export function useUtilizadores() {
  return useQuery({
    queryKey: CHAVES_COBRANCA.utilizadores,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('perfis').select('user_id, nome').eq('activo', true).order('nome')
      if (error) throw erroBD(error)
      return new Map((data as { user_id: string; nome: string }[]).map((p) => [p.user_id, p.nome]))
    },
  })
}

export function useActualizarSituacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('actualizar_situacao_credito')
      if (error) throw erroBD(error)
      return data as number
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVES_COBRANCA.tudo })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['emprestimos'] })
    },
  })
}

export interface NovoContacto {
  id: string
  cobrancaId: string
  tipo: TipoContacto
  resultado: ResultadoContacto
  nota: string
  promessaData: string | null
  promessaValor: string | null
  proximaAccao: string | null
}

export function useRegistarContacto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: NovoContacto) => {
      const { error } = await supabase.rpc('registar_contacto_cobranca', {
        p_id: c.id,
        p_cobranca_id: c.cobrancaId,
        p_tipo: c.tipo,
        p_resultado: c.resultado,
        p_nota: c.nota,
        p_promessa_data: c.promessaData,
        p_promessa_valor: c.promessaValor,
        p_proxima_accao: c.proximaAccao,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_COBRANCA.tudo }),
  })
}

export function useAtribuirCobranca() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, utilizador }: { id: string; utilizador: string | null }) => {
      const { error } = await supabase.rpc('atribuir_cobranca', { p_cobranca_id: id, p_utilizador: utilizador })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_COBRANCA.tudo }),
  })
}
