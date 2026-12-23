/**
 * Outbox: operações feitas sem ligação e a sua sincronização.
 *
 * Idempotência: os clientes têm uuid gerado no dispositivo (reenviar não duplica)
 * e os pagamentos usam o id da operação como chave de idempotência, que o servidor
 * já recusa repetir (pagamentos_idempotencia_uidx). Por isso uma operação pode ser
 * reenviada as vezes que for preciso: entra uma só vez.
 */
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { BUCKET_DOCUMENTOS, limparFicheiro } from '@/lib/documentos'
import { dbOffline, semLigacao, type OperacaoPendente, type TipoOperacao } from './db'

const EVENTO = 'phakiti-outbox'
export const avisarMudanca = () => window.dispatchEvent(new Event(EVENTO))
export function aoMudarFila(f: () => void) {
  window.addEventListener(EVENTO, f)
  return () => window.removeEventListener(EVENTO, f)
}

export async function enfileirar(op: {
  id: string
  tipo: TipoOperacao
  utilizador: string
  instituicao: string
  resumo: string
  dados: Record<string, unknown>
  ficheiro?: File
}) {
  const existente = await dbOffline.outbox.get(op.id)
  await dbOffline.outbox.put({
    ...op,
    ficheiro: op.ficheiro ? new Blob([op.ficheiro], { type: op.ficheiro.type }) : existente?.ficheiro,
    nomeFicheiro: op.ficheiro?.name ?? existente?.nomeFicheiro,
    caminhoCarregado: existente?.caminhoCarregado,
    criadoEm: existente?.criadoEm ?? Date.now(),
    tentativas: existente?.tentativas ?? 0,
    estado: 'pendente',
  })
  avisarMudanca()
}

export async function operacoesDe(utilizador: string): Promise<OperacaoPendente[]> {
  return dbOffline.outbox.where('utilizador').equals(utilizador).sortBy('criadoEm')
}

export async function descartar(id: string) {
  const op = await dbOffline.outbox.get(id)
  if (op?.caminhoCarregado) await limparFicheiro(op.caminhoCarregado)
  await dbOffline.outbox.delete(id)
  avisarMudanca()
}

export async function voltarATentar(id: string) {
  await dbOffline.outbox.update(id, { estado: 'pendente', erro: undefined })
  avisarMudanca()
}

function extensao(nome: string | undefined, tipo: string) {
  const e = nome?.split('.').pop()?.toLowerCase()
  if (e && /^[a-z0-9]{2,5}$/.test(e)) return e
  return tipo === 'application/pdf' ? 'pdf' : (tipo.split('/')[1] ?? 'bin')
}

/** Executa uma operação. Devolve 'ok', 'rede' (tentar mais tarde) ou a mensagem de recusa. */
async function executar(op: OperacaoPendente): Promise<'ok' | 'rede' | string> {
  try {
    if (op.tipo === 'criar_cliente') {
      const { error } = await supabase.from('clientes').insert({ id: op.id, ...op.dados })
      if (!error) return 'ok'
      // já tinha entrado numa tentativa anterior (resposta perdida pela rede)
      if (error.code === '23505' && /clientes_pkey/.test(error.message)) return 'ok'
      if (semLigacao(error)) return 'rede'
      return erroBD(error).message
    }

    if (op.tipo === 'editar_cliente') {
      const id = String(op.dados.id)
      const { id: _ignorar, ...campos } = op.dados
      void _ignorar
      // última escrita vence; a alteração fica na auditoria
      const { error } = await supabase.from('clientes').update(campos).eq('id', id).select('id').single()
      if (!error) return 'ok'
      if (semLigacao(error)) return 'rede'
      return erroBD(error).message
    }

    if (op.tipo === 'documento_cliente') {
      const d = op.dados as { clienteId: string; tipo: string; validade: string | null; descricao: string | null }
      let caminho = op.caminhoCarregado
      if (!caminho) {
        if (!op.ficheiro) return 'O ficheiro perdeu-se neste dispositivo. Descarte e carregue de novo.'
        caminho = `${op.instituicao}/clientes/${d.clienteId}/${crypto.randomUUID()}.${extensao(op.nomeFicheiro, op.ficheiro.type)}`
        const { error } = await supabase.storage
          .from(BUCKET_DOCUMENTOS)
          .upload(caminho, op.ficheiro, { contentType: op.ficheiro.type, upsert: false })
        if (error) return semLigacao(error) ? 'rede' : `Falha ao carregar o documento: ${error.message}`
        await dbOffline.outbox.update(op.id, { caminhoCarregado: caminho })
      }
      const { error } = await supabase.from('cliente_documentos').insert({
        id: op.id,
        cliente_id: d.clienteId,
        tipo: d.tipo,
        descricao: d.descricao,
        validade: d.validade,
        ficheiro_path: caminho,
        nome_ficheiro: (op.nomeFicheiro ?? 'documento').slice(0, 200),
        mime_type: op.ficheiro?.type ?? null,
        tamanho_bytes: op.ficheiro?.size ?? null,
      })
      if (!error) return 'ok'
      if (error.code === '23505' && /cliente_documentos_pkey/.test(error.message)) return 'ok'
      if (semLigacao(error)) return 'rede'
      // recusado: não deixar o ficheiro órfão; ao tentar de novo é carregado outra vez
      await limparFicheiro(caminho)
      await dbOffline.outbox.update(op.id, { caminhoCarregado: undefined })
      return erroBD(error).message
    }

    // registar_pagamento
    const d = op.dados as { emprestimoId: string; valor: string; dataPagamento: string; referencia: string; confirmarDuplicado?: boolean }
    let caminho = op.caminhoCarregado
    if (!caminho) {
      if (!op.ficheiro) return 'O comprovativo perdeu-se neste dispositivo. Descarte e registe de novo.'
      caminho = `${op.instituicao}/pagamentos/${d.emprestimoId}/${crypto.randomUUID()}.${extensao(op.nomeFicheiro, op.ficheiro.type)}`
      const { error } = await supabase.storage
        .from(BUCKET_DOCUMENTOS)
        .upload(caminho, op.ficheiro, { contentType: op.ficheiro.type, upsert: false })
      if (error) return semLigacao(error) ? 'rede' : `Falha ao carregar o comprovativo: ${error.message}`
      await dbOffline.outbox.update(op.id, { caminhoCarregado: caminho })
    }
    const { data, error } = await supabase.rpc('registar_pagamento', {
      p_emprestimo_id: d.emprestimoId,
      p_valor: d.valor,
      p_data_pagamento: d.dataPagamento,
      p_comprovativo_path: caminho,
      p_nome_ficheiro: op.nomeFicheiro ?? 'comprovativo',
      p_referencia_externa: d.referencia?.trim() || null,
      p_chave_idempotencia: op.id,
      p_confirmar_duplicado: d.confirmarDuplicado ?? false,
    })
    if (error) return semLigacao(error) ? 'rede' : erroBD(error).message
    // pagamento já existia com outro comprovativo: remover a cópia carregada agora
    const { data: pag } = await supabase.from('pagamentos').select('comprovativo_path').eq('id', data as string).maybeSingle()
    if (pag && pag.comprovativo_path !== caminho) await limparFicheiro(caminho)
    return 'ok'
  } catch (e) {
    if (semLigacao(e)) return 'rede'
    return e instanceof Error ? e.message : 'Erro desconhecido.'
  }
}

export interface ResultadoSincronizacao {
  enviadas: number
  recusadas: number
  porEnviar: number
}

let emCurso: Promise<ResultadoSincronizacao> | null = null

export const aSincronizar = () => emCurso !== null

/** Envia as operações pendentes do utilizador, por ordem. Pára no primeiro erro de rede. */
export function sincronizar(utilizador: string): Promise<ResultadoSincronizacao> {
  if (emCurso) return emCurso
  emCurso = (async () => {
    let enviadas = 0
    let recusadas = 0
    const ops = (await operacoesDe(utilizador)).filter((o) => o.estado === 'pendente')
    avisarMudanca()
    for (const op of ops) {
      if (!navigator.onLine) break
      const r = await executar(op)
      if (r === 'rede') break
      if (r === 'ok') {
        await dbOffline.outbox.delete(op.id)
        enviadas++
      } else {
        await dbOffline.outbox.update(op.id, { estado: 'erro', erro: r, tentativas: op.tentativas + 1 })
        recusadas++
      }
      avisarMudanca()
    }
    const porEnviar = (await operacoesDe(utilizador)).length
    return { enviadas, recusadas, porEnviar }
  })().finally(() => {
    emCurso = null
    avisarMudanca()
  })
  return emCurso
}
