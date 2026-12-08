import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { carregarFicheiro } from '@/lib/documentos'
import type {
  Aprovacao,
  Emprestimo,
  Garantia,
  MetodoAmortizacao,
  PeriodicidadePrestacao,
  Prestacao,
  ProdutoCredito,
  EstadoAprovacao,
  TipoGarantia,
} from './tipos'

export const CHAVES = {
  produtos: ['emprestimos', 'produtos'] as const,
  lista: ['emprestimos', 'lista'] as const,
  detalhe: (id: string) => ['emprestimos', 'detalhe', id] as const,
  prestacoes: (id: string) => ['emprestimos', 'prestacoes', id] as const,
  aprovacoes: (id: string) => ['emprestimos', 'aprovacoes', id] as const,
  garantias: (id: string) => ['emprestimos', 'garantias', id] as const,
}

export function useProdutos() {
  return useQuery({
    queryKey: CHAVES.produtos,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('produtos_credito')
        .select('*')
        .order('nome')
      if (error) throw erroBD(error)
      return data as ProdutoCredito[]
    },
  })
}

export function useGuardarProduto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (produto: Omit<ProdutoCredito, 'id' | 'instituicao_id' | 'criado_em'> & { id?: string }) => {
      if (produto.id) {
        const { error } = await supabase.from('produtos_credito').update(produto).eq('id', produto.id)
        if (error) throw erroBD(error)
      } else {
        const { error } = await supabase.from('produtos_credito').insert({ id: crypto.randomUUID(), ...produto })
        if (error) throw erroBD(error)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES.produtos }),
  })
}

export function useEmprestimos() {
  return useQuery({
    queryKey: CHAVES.lista,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('emprestimos')
        .select('*, produto:produtos_credito(id,nome,codigo), cliente:clientes(id,nome,bi_numero), grupo:grupos(id,nome)')
        .order('criado_em', { ascending: false })
        .limit(300)
      if (error) throw erroBD(error)
      return data as Emprestimo[]
    },
  })
}

export function useEmprestimo(id: string | undefined) {
  return useQuery({
    queryKey: CHAVES.detalhe(id ?? ''),
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('emprestimos')
        .select('*, produto:produtos_credito(*), cliente:clientes(id,nome,bi_numero), grupo:grupos(id,nome)')
        .eq('id', id!)
        .maybeSingle()
      if (error) throw erroBD(error)
      return data as Emprestimo | null
    },
  })
}

export function useCriarEmprestimo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (dados: {
      id: string
      cliente_id: string
      produto_id: string
      valor_principal: string
      taxa_mensal: string
      metodo_amortizacao: MetodoAmortizacao
      periodicidade: PeriodicidadePrestacao
      prazo_prestacoes: number
      data_primeiro_vencimento: string
      finalidade: string
      observacoes: string | null
    }) => {
      const { data, error } = await supabase
        .from('emprestimos')
        .insert(dados)
        .select('id')
        .single()
      if (error) throw erroBD(error)
      return data.id as string
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: CHAVES.lista })
      qc.invalidateQueries({ queryKey: CHAVES.detalhe(id) })
    },
  })
}

export function usePrestarAprovacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, decisao, observacoes }: { id: string; decisao: EstadoAprovacao; observacoes: string }) => {
      const { error } = await supabase.rpc('decidir_aprovacao', {
        p_emprestimo_id: id,
        p_decisao: decisao,
        p_observacoes: observacoes,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: (_d, p) => {
      qc.invalidateQueries({ queryKey: CHAVES.lista })
      qc.invalidateQueries({ queryKey: CHAVES.detalhe(p.id) })
    },
  })
}

export function useDesembolsar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('desembolsar_emprestimo', { p_emprestimo_id: id })
      if (error) throw erroBD(error)
    },
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: CHAVES.lista })
      qc.invalidateQueries({ queryKey: CHAVES.detalhe(id) })
      qc.invalidateQueries({ queryKey: CHAVES.prestacoes(id) })
    },
  })
}

export function usePrestacoes(id: string) {
  return useQuery({
    queryKey: CHAVES.prestacoes(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('prestacoes')
        .select('*')
        .eq('emprestimo_id', id)
        .order('numero')
      if (error) throw erroBD(error)
      return data as Prestacao[]
    },
  })
}

export function useAprovacoes(id: string) {
  return useQuery({
    queryKey: CHAVES.aprovacoes(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('aprovacoes')
        .select('*')
        .eq('emprestimo_id', id)
        .order('criado_em')
      if (error) throw erroBD(error)
      return data as Aprovacao[]
    },
  })
}

export function useGarantias(id: string) {
  return useQuery({
    queryKey: CHAVES.garantias(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('garantias')
        .select('*')
        .eq('emprestimo_id', id)
        .order('criado_em')
      if (error) throw erroBD(error)
      return data as Garantia[]
    },
  })
}

export function useGuardarGarantia(instituicaoId: string, emprestimoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (dados: {
      tipo: TipoGarantia
      descricao: string
      valor_estimado: string | null
      registo_referencia: string | null
      estado: 'registada' | 'pendente'
      ficheiro: File | null
    }) => {
      let caminho: string | null = null
      if (dados.ficheiro) caminho = await carregarFicheiro(instituicaoId, 'garantias', emprestimoId, dados.ficheiro)
      const { error } = await supabase.from('garantias').insert({
        id: crypto.randomUUID(),
        emprestimo_id: emprestimoId,
        tipo: dados.tipo,
        descricao: dados.descricao,
        valor_estimado: dados.valor_estimado,
        registo_referencia: dados.registo_referencia,
        estado: dados.estado,
        ficheiro_path: caminho,
        nome_ficheiro: dados.ficheiro?.name ?? null,
        registado_em: dados.estado === 'registada' ? new Date().toISOString() : null,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES.garantias(emprestimoId) }),
  })
}
