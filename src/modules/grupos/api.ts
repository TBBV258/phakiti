// Acesso a dados dos grupos solidários
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { carregarFicheiro, limparFicheiro } from '@/lib/documentos'
import type { EstadoGrupo, Grupo, GrupoDocumento, GrupoMembro, PapelMembroGrupo, TipoDocumentoGrupo } from './tipos'

export const CHAVES_GRUPO = {
  lista: (pesquisa: string) => ['grupos', 'lista', pesquisa] as const,
  grupo: (id: string) => ['grupos', 'detalhe', id] as const,
  membros: (id: string) => ['grupos', 'membros', id] as const,
  documentos: (id: string) => ['grupos', 'documentos', id] as const,
}

export type GrupoResumo = Grupo & { grupo_membros: { count: number }[] }

export function useGrupos(pesquisa: string) {
  return useQuery({
    queryKey: CHAVES_GRUPO.lista(pesquisa),
    queryFn: async (): Promise<GrupoResumo[]> => {
      let q = supabase.from('grupos').select('*, grupo_membros(count)').order('nome').limit(200)
      const t = pesquisa.replace(/[%_,()\\*]/g, ' ').trim()
      if (t) q = q.ilike('nome', `%${t}%`)
      const { data, error } = await q
      if (error) throw erroBD(error)
      return data as GrupoResumo[]
    },
  })
}

export function useGrupo(id: string | undefined) {
  return useQuery({
    queryKey: CHAVES_GRUPO.grupo(id ?? ''),
    enabled: !!id,
    queryFn: async (): Promise<Grupo | null> => {
      const { data, error } = await supabase.from('grupos').select('*').eq('id', id!).maybeSingle()
      if (error) throw erroBD(error)
      return data as Grupo | null
    },
  })
}

export interface DadosGrupo {
  nome: string
  data_constituicao: string | null
  local_reuniao: string | null
  periodicidade_reuniao: string | null
  responsabilidade_solidaria: boolean
  observacoes: string | null
}

export function useGuardarGrupo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, dados, novo }: { id: string; dados: DadosGrupo; novo: boolean }) => {
      const { data, error } = novo
        ? await supabase.from('grupos').insert({ id, ...dados }).select('id').single()
        : await supabase.from('grupos').update(dados).eq('id', id).select('id').single()
      if (error) throw erroBD(error)
      return data.id as string
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['grupos', 'lista'] })
      qc.invalidateQueries({ queryKey: CHAVES_GRUPO.grupo(id) })
    },
  })
}

export function useMudarEstadoGrupo(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (estado: EstadoGrupo) => {
      const { data, error } = await supabase.from('grupos').update({ estado }).eq('id', id).select('id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Sem permissão para alterar o grupo.')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['grupos', 'lista'] })
      qc.invalidateQueries({ queryKey: CHAVES_GRUPO.grupo(id) })
    },
  })
}

// ---------------------------------------------------------------------------
// Membros
// ---------------------------------------------------------------------------

export function useMembros(grupoId: string) {
  return useQuery({
    queryKey: CHAVES_GRUPO.membros(grupoId),
    queryFn: async (): Promise<GrupoMembro[]> => {
      const { data, error } = await supabase
        .from('grupo_membros')
        .select('grupo_id, cliente_id, papel, entrou_em, clientes(id, nome, bi_numero, telefone, estado)')
        .eq('grupo_id', grupoId)
        .order('entrou_em')
      if (error) throw erroBD(error)
      return data as unknown as GrupoMembro[]
    },
  })
}

function invalidarMembros(qc: ReturnType<typeof useQueryClient>, grupoId: string, clienteId?: string) {
  qc.invalidateQueries({ queryKey: CHAVES_GRUPO.membros(grupoId) })
  qc.invalidateQueries({ queryKey: ['grupos', 'lista'] })
  if (clienteId) qc.invalidateQueries({ queryKey: ['clientes', 'grupos', clienteId] })
}

export function useAdicionarMembro(grupoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ clienteId, papel }: { clienteId: string; papel: PapelMembroGrupo }) => {
      const { error } = await supabase.from('grupo_membros').insert({ grupo_id: grupoId, cliente_id: clienteId, papel })
      if (error) throw erroBD(error)
      return clienteId
    },
    onSuccess: (clienteId) => invalidarMembros(qc, grupoId, clienteId),
  })
}

export function useMudarPapelMembro(grupoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ clienteId, papel }: { clienteId: string; papel: PapelMembroGrupo }) => {
      // só pode haver um representante: o actual passa a membro primeiro
      if (papel === 'representante') {
        const { error: e1 } = await supabase
          .from('grupo_membros')
          .update({ papel: 'membro' })
          .eq('grupo_id', grupoId)
          .eq('papel', 'representante')
          .neq('cliente_id', clienteId)
        if (e1) throw erroBD(e1)
      }
      const { data, error } = await supabase
        .from('grupo_membros')
        .update({ papel })
        .eq('grupo_id', grupoId)
        .eq('cliente_id', clienteId)
        .select('cliente_id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Sem permissão para alterar o membro.')
      return clienteId
    },
    onSuccess: (clienteId) => invalidarMembros(qc, grupoId, clienteId),
  })
}

export function useRemoverMembro(grupoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (clienteId: string) => {
      const { data, error } = await supabase
        .from('grupo_membros')
        .delete()
        .eq('grupo_id', grupoId)
        .eq('cliente_id', clienteId)
        .select('cliente_id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Sem permissão para remover o membro.')
      return clienteId
    },
    onSuccess: (clienteId) => invalidarMembros(qc, grupoId, clienteId),
  })
}

/** Pesquisa de clientes activos para adicionar ao grupo */
export function usePesquisaClientesActivos(termo: string) {
  return useQuery({
    queryKey: ['clientes', 'pesquisa-activos', termo],
    enabled: termo.trim().length >= 2,
    queryFn: async () => {
      const t = termo.replace(/[%_,()\\*]/g, ' ').trim()
      const { data, error } = await supabase
        .from('clientes')
        .select('id, nome, bi_numero, telefone')
        .eq('estado', 'activo')
        .or(`nome.ilike.*${t}*,bi_numero.ilike.*${t.toUpperCase().replace(/\s/g, '')}*`)
        .order('nome')
        .limit(10)
      if (error) throw erroBD(error)
      return data as { id: string; nome: string; bi_numero: string; telefone: string }[]
    },
  })
}

// ---------------------------------------------------------------------------
// Documentos do grupo
// ---------------------------------------------------------------------------

export function useDocumentosGrupo(grupoId: string) {
  return useQuery({
    queryKey: CHAVES_GRUPO.documentos(grupoId),
    queryFn: async (): Promise<GrupoDocumento[]> => {
      const { data, error } = await supabase
        .from('grupo_documentos')
        .select('*')
        .eq('grupo_id', grupoId)
        .order('criado_em', { ascending: false })
      if (error) throw erroBD(error)
      return data as GrupoDocumento[]
    },
  })
}

export function useCarregarDocumentoGrupo(instituicaoId: string, grupoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { tipo: TipoDocumentoGrupo; ficheiro: File; data: string | null; descricao: string | null }) => {
      const caminho = await carregarFicheiro(instituicaoId, 'grupos', grupoId, p.ficheiro)
      const { error } = await supabase.from('grupo_documentos').insert({
        id: crypto.randomUUID(),
        grupo_id: grupoId,
        tipo: p.tipo,
        descricao: p.descricao,
        data_documento: p.data,
        ficheiro_path: caminho,
        nome_ficheiro: p.ficheiro.name.slice(0, 200),
        mime_type: p.ficheiro.type,
        tamanho_bytes: p.ficheiro.size,
      })
      if (error) {
        await limparFicheiro(caminho)
        throw erroBD(error)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_GRUPO.documentos(grupoId) }),
  })
}

export function useVerificarDocumentoGrupo(grupoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, verificado }: { id: string; verificado: boolean }) => {
      const { data, error } = await supabase
        .from('grupo_documentos')
        .update({ verificado_em: verificado ? new Date().toISOString() : null })
        .eq('id', id)
        .select('id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Sem permissão para verificar este documento.')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_GRUPO.documentos(grupoId) }),
  })
}

export function useApagarDocumentoGrupo(grupoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (doc: { id: string; ficheiro_path: string }) => {
      const { data, error } = await supabase.from('grupo_documentos').delete().eq('id', doc.id).select('id')
      if (error) throw erroBD(error)
      if (!data?.length) throw new Error('Não é possível apagar: o documento já foi verificado ou não tem permissão.')
      await limparFicheiro(doc.ficheiro_path)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_GRUPO.documentos(grupoId) }),
  })
}
