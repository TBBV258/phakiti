import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { carregarFicheiro, limparFicheiro } from '@/lib/documentos'
import type { Pagamento } from './tipos'
import { formatMZN, Decimal } from '@/lib/money'
import { useAuth } from '@/modules/auth/contexto'
import { semLigacao } from '@/offline/db'
import { enfileirar } from '@/offline/fila'

export const CHAVES_PAGAMENTOS = {
  lista: ['pagamentos', 'lista'] as const,
  emprestimos: ['pagamentos', 'emprestimos'] as const,
}

export interface EmprestimoPagamento {
  id: string
  numero: string | null
  estado: string
  cliente: { id: string; nome: string } | null
  grupo: { id: string; nome: string } | null
}

export function usePagamentos() {
  return useQuery({
    queryKey: CHAVES_PAGAMENTOS.lista,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pagamentos')
        .select('*, emprestimo:emprestimos!pagamentos_emprestimo_inst_fk(id,numero,cliente:clientes(id,nome),grupo:grupos(id,nome)), recibo:recibos(numero,emitido_em)')
        .order('criado_em', { ascending: false })
        .limit(300)
      if (error) throw erroBD(error)
      return (data ?? []) as Pagamento[]
    },
  })
}

export function useEmprestimosParaPagamento() {
  return useQuery({
    queryKey: CHAVES_PAGAMENTOS.emprestimos,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('emprestimos')
        .select('id,numero,estado,cliente:clientes(id,nome),grupo:grupos(id,nome)')
        .in('estado', ['desembolsado', 'activo'])
        .order('criado_em', { ascending: false })
      if (error) throw erroBD(error)
      return ((data ?? []) as unknown as Array<{
        id: string
        numero: string | null
        estado: string
        cliente: { id: string; nome: string } | { id: string; nome: string }[] | null
        grupo: { id: string; nome: string } | { id: string; nome: string }[] | null
      }>).map((item) => ({
        id: item.id,
        numero: item.numero,
        estado: item.estado,
        cliente: Array.isArray(item.cliente) ? item.cliente[0] ?? null : item.cliente,
        grupo: Array.isArray(item.grupo) ? item.grupo[0] ?? null : item.grupo,
      })) as EmprestimoPagamento[]
    },
  })
}

/**
 * Regista um pagamento. Devolve o id do pagamento, ou null quando não há ligação:
 * nesse caso o pagamento e o comprovativo ficam na fila deste dispositivo e são
 * enviados depois, com a mesma chave de idempotência (entra uma só vez).
 */
/** O servidor encontrou um pagamento igual (mesmo empréstimo, valor e data). */
export class ErroPossivelDuplicado extends Error {}

type DadosPagamento = {
  emprestimoId: string
  valor: string
  dataPagamento: string
  referencia: string
  chaveIdempotencia: string
  ficheiro: File
  /** Ex.: número do empréstimo, para a lista de envios pendentes */
  rotulo?: string
  /** O utilizador confirmou que não é um duplicado */
  confirmarDuplicado?: boolean
}

/**
 * Regista o pagamento; se o servidor avisar de um possível duplicado, pergunta ao
 * utilizador e, se ele confirmar, regista de novo com a confirmação.
 */
export async function registarComConfirmacao(
  registar: (d: DadosPagamento) => Promise<string | null>,
  dados: DadosPagamento,
): Promise<string | null> {
  try {
    return await registar(dados)
  } catch (e) {
    if (!(e instanceof ErroPossivelDuplicado)) throw e
    if (!window.confirm(`${e.message}\n\nSe for outro pagamento (por exemplo, duas prestações pagas no mesmo dia), confirme para o registar.`)) {
      throw new Error('Pagamento não registado: possível duplicado.', { cause: e })
    }
    return registar({ ...dados, confirmarDuplicado: true })
  }
}

export function useRegistarPagamento(instituicaoId: string) {
  const qc = useQueryClient()
  const { sessao } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (dados: DadosPagamento): Promise<string | null> => {
      const paraFila = async () => {
        await enfileirar({
          id: dados.chaveIdempotencia,
          tipo: 'registar_pagamento',
          utilizador: sessao!.user.id,
          instituicao: instituicaoId,
          resumo: `Pagamento de ${formatMZN(new Decimal(dados.valor))}${dados.rotulo ? ` — ${dados.rotulo}` : ''}`,
          dados: {
            emprestimoId: dados.emprestimoId,
            valor: dados.valor,
            dataPagamento: dados.dataPagamento,
            referencia: dados.referencia,
            confirmarDuplicado: dados.confirmarDuplicado ?? false,
          },
          ficheiro: dados.ficheiro,
        })
        return null
      }
      if (!navigator.onLine) return paraFila()
      let caminho: string
      try {
        caminho = await carregarFicheiro(instituicaoId, 'pagamentos', dados.emprestimoId, dados.ficheiro)
      } catch (e) {
        if (semLigacao(e)) return paraFila()
        throw e
      }
      const { data, error } = await supabase.rpc('registar_pagamento', {
        p_emprestimo_id: dados.emprestimoId,
        p_valor: dados.valor,
        p_data_pagamento: dados.dataPagamento,
        p_comprovativo_path: caminho,
        p_nome_ficheiro: dados.ficheiro.name,
        p_referencia_externa: dados.referencia.trim() || null,
        p_chave_idempotencia: dados.chaveIdempotencia,
        p_confirmar_duplicado: dados.confirmarDuplicado ?? false,
      })
      if (error) {
        if (semLigacao(error)) return paraFila()
        // O registo foi recusado: não deixar o comprovativo órfão no Storage.
        await limparFicheiro(caminho)
        if (error.code === 'PH001') throw new ErroPossivelDuplicado(error.message)
        throw erroBD(error)
      }
      const { data: pagamento, error: erroConsulta } = await supabase
        .from('pagamentos')
        .select('comprovativo_path')
        .eq('id', data)
        .single()
      if (erroConsulta) throw erroBD(erroConsulta)
      // Repetição com a mesma chave: o pagamento já tinha outro comprovativo; remover a cópia nova.
      if (pagamento.comprovativo_path !== caminho) await limparFicheiro(caminho)
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVES_PAGAMENTOS.lista }),
  })
}

export function useConfirmarPagamento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('confirmar_pagamento', { p_pagamento_id: id })
      if (error) throw erroBD(error)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVES_PAGAMENTOS.lista })
      qc.invalidateQueries({ queryKey: ['emprestimos'] })
    },
  })
}

export function useEstornarPagamento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { error } = await supabase.rpc('estornar_pagamento', {
        p_pagamento_id: id,
        p_motivo: motivo,
      })
      if (error) throw erroBD(error)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVES_PAGAMENTOS.lista })
      qc.invalidateQueries({ queryKey: ['emprestimos'] })
    },
  })
}
