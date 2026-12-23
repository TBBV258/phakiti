// Acesso a dados de clientes (TanStack Query + Supabase; RLS faz o isolamento)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { carregarFicheiro, limparFicheiro } from '@/lib/documentos'
import type { Cliente, ClienteDocumento, ClienteReferencia, TipoDocumentoCliente } from './tipos'
import type { DadosCliente } from './validacao'
import { useAuth } from '@/modules/auth/contexto'
import { semLigacao } from '@/offline/db'
import { enfileirar } from '@/offline/fila'

export const CHAVES = {
  lista: (pesquisa: string, estado: string) => ['clientes', 'lista', pesquisa, estado] as const,
  cliente: (id: string) => ['clientes', 'detalhe', id] as const,
  documentos: (id: string) => ['clientes', 'documentos', id] as const,
  referencias: (id: string) => ['clientes', 'referencias', id] as const,
  emFalta: (id: string) => ['clientes', 'em-falta', id] as const,
  gruposDoCliente: (id: string) => ['clientes', 'grupos', id] as const,
}

const COLUNAS_LISTA = 'id, nome, bi_numero, nuit, telefone, bairro, risco_cliente, estado, criado_em'
export type ClienteResumo = Pick<
  Cliente,
  'id' | 'nome' | 'bi_numero' | 'nuit' | 'telefone' | 'bairro' | 'risco_cliente' | 'estado' | 'criado_em'
>

/** Escapa caracteres com significado nos filtros do PostgREST */
function termoSeguro(t: string) {
  return t.replace(/[%_,()\\*]/g, ' ').trim()
}

export function useClientes(pesquisa: string, estado: string) {
  return useQuery({
    queryKey: CHAVES.lista(pesquisa, estado),
    queryFn: async (): Promise<ClienteResumo[]> => {
      let q = supabase.from('clientes').select(COLUNAS_LISTA).order('nome').limit(200)
      if (estado) q = q.eq('estado', estado)
      const t = termoSeguro(pesquisa)
      if (t) {
        const digitos = t.replace(/\D/g, '')
        const filtros = [`nome.ilike.*${t}*`, `bi_numero.ilike.*${t.toUpperCase().replace(/\s/g, '')}*`]
        if (digitos.length >= 3) filtros.push(`nuit.ilike.*${digitos}*`, `telefone.ilike.*${digitos.replace(/^258/, '')}*`)
        q = q.or(filtros.join(','))
      }
      const { data, error } = await q
      if (error) throw erroBD(error)
      return data as ClienteResumo[]
    },
  })
}

export function useCliente(id: string | undefined) {
  return useQuery({
    queryKey: CHAVES.cliente(id ?? ''),
    enabled: !!id,
    queryFn: async (): Promise<Cliente | null> => {
      const { data, error } = await supabase.from('clientes').select('*').eq('id', id!).maybeSingle()
      if (error) throw erroBD(error)
      return data as Cliente | null
    },
  })
}

export function useGuardarCliente() {
  const qc = useQueryClient()
  const { sessao, perfil } = useAuth()
  return useMutation({
    // 'always': sem ligação a função corre na mesma e põe a operação na fila
    networkMode: 'always',
    mutationFn: async ({ id, dados, novo }: { id: string; dados: DadosCliente; novo: boolean }): Promise<{ id: string; offline: boolean }> => {
      const paraFila = async () => {
        await enfileirar({
          id: novo ? id : `editar-${id}`,
          tipo: novo ? 'criar_cliente' : 'editar_cliente',
          utilizador: sessao!.user.id,
          instituicao: perfil!.instituicao_id!,
          resumo: `${novo ? 'Novo cliente' : 'Alteração do cliente'}: ${dados.nome}`,
          dados: novo ? { ...dados } : { id, ...dados },
        })
        return { id, offline: true }
      }
      if (!navigator.onLine) return paraFila()
      const { data, error } = novo
        ? await supabase.from('clientes').insert({ id, ...dados }).select('id').single()
        : await supabase.from('clientes').update(dados).eq('id', id).select('id').single()
      if (error) {
        if (semLigacao(error)) return paraFila()
        throw erroBD(error)
      }
      return { id: data.id as string, offline: false }
    },
    onSuccess: ({ id, offline }) => {
      if (offline) return
      qc.invalidateQueries({ queryKey: ['clientes', 'lista'] })
      qc.invalidateQueries({ queryKey: CHAVES.cliente(id) })
    },
  })
}

// ---------------------------------------------------------------------------
// Documentos
// ---------------------------------------------------------------------------

export function useDocumentosCliente(clienteId: string) {
  return useQuery({
    queryKey: CHAVES.documentos(clienteId),
    queryFn: async (): Promise<ClienteDocumento[]> => {
      const { data, error } = await supabase
        .from('cliente_documentos')
        .select('*')
        .eq('cliente_id', clienteId)
        .order('criado_em', { ascending: false })
      if (error) throw erroBD(error)
      return data as ClienteDocumento[]
    },
  })
}

export interface DocumentoEmFalta {
  tipo: TipoDocumentoCliente
  motivo: string
}

/** Documentos obrigatórios em falta (ou expirados); valor = montante do empréstimo pretendido */
export function useDocumentosEmFalta(clienteId: string, valor?: string | null) {
  return useQuery({
    queryKey: [...CHAVES.emFalta(clienteId), valor ?? null],
    queryFn: async (): Promise<DocumentoEmFalta[]> => {
      const { data, error } = await supabase.rpc('documentos_cliente_em_falta', {
        p_cliente_id: clienteId,
        p_valor: valor ?? null,
      })
      if (error) throw erroBD(error)
      return (data ?? []) as DocumentoEmFalta[]
    },
  })
}

export function useCarregarDocumentoCliente(instituicaoId: string, clienteId: string) {
  const qc = useQueryClient()
  const { sessao } = useAuth()
  return useMutation({
    // 'always': sem ligação o documento fica guardado neste dispositivo e entra na fila
    networkMode: 'always',
    mutationFn: async (p: { tipo: TipoDocumentoCliente; ficheiro: File; validade: string | null; descricao: string | null }): Promise<boolean> => {
      const id = crypto.randomUUID()
      const paraFila = async () => {
        await enfileirar({
          id,
          tipo: 'documento_cliente',
          utilizador: sessao!.user.id,
          instituicao: instituicaoId,
          resumo: `Documento do cliente: ${p.ficheiro.name.slice(0, 60)}`,
          dados: { clienteId, tipo: p.tipo, validade: p.validade, descricao: p.descricao },
          ficheiro: p.ficheiro,
        })
        return true
      }
      if (!navigator.onLine) return paraFila()
      let caminho: string
      try {
        caminho = await carregarFicheiro(instituicaoId, 'clientes', clienteId, p.ficheiro)
      } catch (e) {
        if (semLigacao(e)) return paraFila()
        throw e
      }
      const { error } = await supabase.from('cliente_documentos').insert({
        id,
        cliente_id: clienteId,
        tipo: p.tipo,
        descricao: p.descricao,
        validade: p.validade,
        ficheiro_path: caminho,
        nome_ficheiro: p.ficheiro.name.slice(0, 200),
        mime_type: p.ficheiro.type,
        tamanho_bytes: p.ficheiro.size,
      })
      if (error) {
        // não deixa ficheiros órfãos no Storage
        await limparFicheiro(caminho)
        if (semLigacao(error)) return paraFila()
        throw erroBD(error)
      }
      return false
    },
    onSuccess: (offline) => {
      if (offline) return
      qc.invalidateQueries({ queryKey: CHAVES.documentos(clienteId) })
      qc.invalidateQueries({ queryKey: CHAVES.emFalta(clienteId) })
    },
  })
}

export function useVerificarDocumentoCliente(clienteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, verificado }: { id: string; verificado: boolean }) => {
      // o servidor carimba quem verificou e quando (trigger)
      const { data, error } = await supabase
        .from('cliente_documentos')
        .update({ verificado_em: verificado ? new Date().toISOString() : null })
        .eq('id', id)
        .select('id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Sem permissão para verificar este documento.')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVES.documentos(clienteId) })
      // um documento por verificar conta como em falta para o desembolso
      qc.invalidateQueries({ queryKey: CHAVES.emFalta(clienteId) })
    },
  })
}

export function useApagarDocumentoCliente(clienteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (doc: ClienteDocumento) => {
      const { data, error } = await supabase.from('cliente_documentos').delete().eq('id', doc.id).select('id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Não é possível apagar: o documento já foi verificado ou não tem permissão.')
      await limparFicheiro(doc.ficheiro_path)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVES.documentos(clienteId) })
      qc.invalidateQueries({ queryKey: CHAVES.emFalta(clienteId) })
    },
  })
}

// ---------------------------------------------------------------------------
// Referências
// ---------------------------------------------------------------------------

export function useReferencias(clienteId: string) {
  return useQuery({
    queryKey: CHAVES.referencias(clienteId),
    queryFn: async (): Promise<ClienteReferencia[]> => {
      const { data, error } = await supabase
        .from('cliente_referencias')
        .select('*')
        .eq('cliente_id', clienteId)
        .order('criado_em')
      if (error) throw erroBD(error)
      return data as ClienteReferencia[]
    },
  })
}

export function useAdicionarReferencia(clienteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (r: { nome: string; telefone: string; relacao: string; morada: string | null }) => {
      const { error } = await supabase
        .from('cliente_referencias')
        .insert({ id: crypto.randomUUID(), cliente_id: clienteId, ...r })
      if (error) throw erroBD(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES.referencias(clienteId) }),
  })
}

export function useRemoverReferencia(clienteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('cliente_referencias').delete().eq('id', id).select('id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Sem permissão para remover a referência.')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES.referencias(clienteId) }),
  })
}

// ---------------------------------------------------------------------------
// Grupos a que o cliente pertence
// ---------------------------------------------------------------------------

export function useGruposDoCliente(clienteId: string) {
  return useQuery({
    queryKey: CHAVES.gruposDoCliente(clienteId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('grupo_membros')
        .select('papel, grupos(id, nome, estado)')
        .eq('cliente_id', clienteId)
      if (error) throw erroBD(error)
      return (data ?? []) as unknown as { papel: string; grupos: { id: string; nome: string; estado: string } | null }[]
    },
  })
}

// -----------------------------------------------------------------------------
// Pontuação de risco e histórico de crédito do cliente
// -----------------------------------------------------------------------------
export type BandaPontuacao = 'A' | 'B' | 'C' | 'D'

export interface PontuacaoCliente {
  pontuacao: number
  banda: BandaPontuacao
  sem_historico: boolean
  factores: { descricao: string; pontos: number }[]
  dados: {
    emprestimos_liquidados: number
    emprestimos_activos: number
    emprestimos_abatidos: number
    dias_atraso_actual: number
    prestacoes_vencidas: number
    prestacoes_pagas_com_atraso: number
    acordos_cumpridos: number
    acordos_incumpridos: number
    renegociacoes_aprovadas: number
  }
}

/** Função ainda não criada no Supabase (migração por aplicar) */
function semFuncao(erro: { code?: string }) {
  return erro.code === 'PGRST202' || erro.code === '42883'
}

export function usePontuacaoCliente(clienteId: string | undefined) {
  return useQuery({
    queryKey: ['clientes', 'pontuacao', clienteId ?? ''],
    enabled: !!clienteId,
    retry: 1,
    queryFn: async (): Promise<PontuacaoCliente | null> => {
      const { data, error } = await supabase.rpc('pontuacao_cliente', { p_cliente_id: clienteId! })
      if (error) {
        if (semFuncao(error)) return null
        throw erroBD(error)
      }
      return data as PontuacaoCliente
    },
  })
}

/** Pontuação de todos os clientes da instituição (Map cliente → pontuação) */
export function usePontuacoesClientes() {
  return useQuery({
    queryKey: ['clientes', 'pontuacoes'],
    retry: 1,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('pontuacoes_clientes')
      if (error) {
        if (semFuncao(error)) return new Map<string, { pontuacao: number; banda: BandaPontuacao }>()
        throw erroBD(error)
      }
      const mapa = new Map<string, { pontuacao: number; banda: BandaPontuacao }>()
      for (const l of (data ?? []) as { cliente_id: string; pontuacao: number; banda: BandaPontuacao }[]) {
        mapa.set(l.cliente_id, { pontuacao: l.pontuacao, banda: l.banda })
      }
      return mapa
    },
  })
}

export interface EmprestimoDoCliente {
  id: string
  numero: string
  valor_principal: string
  prazo_prestacoes: number
  periodicidade: string
  estado: string
  data_pedido: string
  desembolsado_em: string | null
  situacao: { dias_atraso: number; classe_risco: string; capital_em_divida: string } | null
}

export function useEmprestimosDoCliente(clienteId: string) {
  return useQuery({
    queryKey: ['clientes', 'emprestimos', clienteId],
    queryFn: async (): Promise<EmprestimoDoCliente[]> => {
      const { data, error } = await supabase
        .from('emprestimos')
        .select(
          'id, numero, valor_principal, prazo_prestacoes, periodicidade, estado, data_pedido, desembolsado_em, situacao:situacao_credito(dias_atraso, classe_risco, capital_em_divida)',
        )
        .eq('cliente_id', clienteId)
        .order('data_pedido', { ascending: false })
      if (error) {
        // sem a tabela situacao_credito (Fase 5 por aplicar) lê só os empréstimos
        const simples = await supabase
          .from('emprestimos')
          .select('id, numero, valor_principal, prazo_prestacoes, periodicidade, estado, data_pedido, desembolsado_em')
          .eq('cliente_id', clienteId)
          .order('data_pedido', { ascending: false })
        if (simples.error) throw erroBD(simples.error)
        return (simples.data ?? []).map((e) => ({ ...e, situacao: null })) as EmprestimoDoCliente[]
      }
      return (data ?? []).map((e) => ({
        ...e,
        situacao: Array.isArray(e.situacao) ? (e.situacao[0] ?? null) : (e.situacao ?? null),
      })) as EmprestimoDoCliente[]
    },
  })
}
