// Pedidos de suporte (tickets): a instituição abre e responde; o Super Admin vê
// todos, responde e altera estado/prioridade. Toda a escrita passa por RPC.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'

export type EstadoTicket = 'aberto' | 'em_curso' | 'aguarda_cliente' | 'resolvido' | 'fechado'
export type PrioridadeTicket = 'baixa' | 'normal' | 'alta' | 'urgente'
export type CategoriaTicket = 'tecnico' | 'licenca' | 'dispositivos' | 'faturacao' | 'formacao' | 'outro'

export const NOMES_ESTADO_TICKET: Record<EstadoTicket, string> = {
  aberto: 'Aberto',
  em_curso: 'Em curso',
  aguarda_cliente: 'Aguarda resposta',
  resolvido: 'Resolvido',
  fechado: 'Fechado',
}
export const CORES_ESTADO_TICKET: Record<EstadoTicket, string> = {
  aberto: 'bg-dourado/20 text-foreground',
  em_curso: 'bg-primary-soft text-primary-soft-foreground',
  aguarda_cliente: 'bg-warning/20 text-foreground',
  resolvido: 'bg-primary/15 text-primary',
  fechado: 'bg-muted text-muted-foreground',
}
export const NOMES_PRIORIDADE: Record<PrioridadeTicket, string> = { baixa: 'Baixa', normal: 'Normal', alta: 'Alta', urgente: 'Urgente' }
export const NOMES_CATEGORIA_TICKET: Record<CategoriaTicket, string> = {
  tecnico: 'Problema técnico',
  licenca: 'Licença',
  dispositivos: 'Dispositivos',
  faturacao: 'Pagamentos e facturação',
  formacao: 'Dúvida / formação',
  outro: 'Outro',
}

export interface Ticket {
  id: string
  instituicao_id: string
  numero: number
  assunto: string
  categoria: CategoriaTicket
  prioridade: PrioridadeTicket
  estado: EstadoTicket
  criado_em: string
  actualizado_em: string
  instituicao?: { nome: string } | null
}

export interface MensagemTicket {
  id: string
  autor_nome: string | null
  do_suporte: boolean
  texto: string
  criado_em: string
}

const CHAVE = ['suporte'] as const

/** Lista os tickets visíveis (RLS: os seus / da instituição / todos para o Super Admin) */
export function useTickets(comInstituicao = false) {
  return useQuery({
    queryKey: [...CHAVE, 'lista', comInstituicao],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tickets_suporte')
        .select(`id, instituicao_id, numero, assunto, categoria, prioridade, estado, criado_em, actualizado_em${comInstituicao ? ', instituicao:instituicoes(nome)' : ''}`)
        .order('actualizado_em', { ascending: false })
        .limit(300)
      if (error) throw erroBD(error)
      return (data ?? []) as unknown as Ticket[]
    },
  })
}

export function useMensagensTicket(ticketId: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'mensagens', ticketId],
    enabled: !!ticketId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ticket_mensagens')
        .select('id, autor_nome, do_suporte, texto, criado_em')
        .eq('ticket_id', ticketId!)
        .order('criado_em')
      if (error) throw erroBD(error)
      return (data ?? []) as MensagemTicket[]
    },
  })
}

function useInvalidar() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: CHAVE })
}

export function useAbrirTicket() {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (p: { assunto: string; categoria: CategoriaTicket; prioridade: PrioridadeTicket; texto: string }) => {
      const { data, error } = await supabase.rpc('abrir_ticket', {
        p_id: crypto.randomUUID(),
        p_assunto: p.assunto,
        p_categoria: p.categoria,
        p_prioridade: p.prioridade,
        p_texto: p.texto,
      })
      if (error) throw erroBD(error)
      return data as string
    },
    onSuccess: invalidar,
  })
}

export function useResponderTicket() {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (p: { ticketId: string; texto: string }) => {
      const { error } = await supabase.rpc('responder_ticket', { p_ticket_id: p.ticketId, p_texto: p.texto })
      if (error) throw erroBD(error)
    },
    onSuccess: invalidar,
  })
}

export function useDefinirEstadoTicket() {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (p: { ticketId: string; estado: EstadoTicket; prioridade?: PrioridadeTicket }) => {
      const { error } = await supabase.rpc('definir_estado_ticket', {
        p_ticket_id: p.ticketId,
        p_estado: p.estado,
        p_prioridade: p.prioridade ?? null,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: invalidar,
  })
}
