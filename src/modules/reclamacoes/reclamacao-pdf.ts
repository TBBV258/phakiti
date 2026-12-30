/** Documentos do livro de reclamações: comprovativo de recepção e resposta escrita */
import { DocumentoPdf, VIAS_FISCAIS, dataPdf } from '@/lib/pdf'
import type { Instituicao } from '@/lib/tipos'
import { NOMES_CANAL, NOMES_CATEGORIA, PRAZO_RESPOSTA_DIAS, PRORROGACAO_DIAS, type Reclamacao } from './tipos'
import { formatarDataHoraCurta as dataHora } from '@/lib/formatos'

// TODO(confirmar): texto legal do comprovativo e da resposta (Aviso 9/GBM/2020) e
// contactos do Banco de Moçambique para o reclamante que não aceitar a resposta.
// TODO(confirmar): texto legal do livro de reclamações (Aviso n.º 9/GBM/2020)
const NOTA = 'A instituição responde por escrito no prazo legal. Guarde o número desta reclamação.'

function dadosReclamante(doc: DocumentoPdf, r: Reclamacao) {
  doc.seccao('Reclamante')
  doc.campos([
    ['Nome', r.reclamante_nome],
    ['Identificação', r.reclamante_identificacao],
    ['Nacionalidade', r.reclamante_nacionalidade],
    ['Contacto', r.reclamante_contacto],
    ['Endereço', r.reclamante_endereco],
    ['Empréstimo', r.emprestimo?.numero ?? '-'],
  ])
}

export async function gerarComprovativoReclamacao(instituicao: Instituicao | null, r: Reclamacao) {
  const doc = await DocumentoPdf.criar({
    titulo: 'Comprovativo de reclamação',
    subtitulo: 'Livro de reclamações electrónico',
    referencia: r.numero,
    instituicao,
    notaRodape: NOTA,
    porVias: true,
  })
  for (const via of VIAS_FISCAIS) {
    doc.iniciarVia(via)
    dadosReclamante(doc, r)
    doc.seccao('Reclamação')
    doc.campos([
      ['Número', r.numero],
      ['Recebida em', dataHora(r.recebida_em)],
      ['Canal', NOMES_CANAL[r.canal]],
      ['Assunto', NOMES_CATEGORIA[r.categoria]],
      ['Prazo de resposta', dataPdf(r.prazo_resposta)],
      ['Confirmada pelo reclamante', r.confirmada_pelo_reclamante ? 'Sim' : 'Não'],
    ])
    doc.paragrafo(r.conteudo, { tamanho: 9 })
    doc.paragrafo(
      `A instituição responde por escrito no prazo de ${PRAZO_RESPOSTA_DIAS} dias a contar da recepção. Em casos justificados o prazo pode ser prorrogado uma vez por ${PRORROGACAO_DIAS} dias, e o reclamante é informado do motivo.`,
      { tamanho: 9 },
    )
    doc.assinaturas(['O reclamante', `Por ${instituicao?.nome ?? 'a instituição'}`])
  }
  doc.guardar(`Reclamacao-${r.numero}.pdf`)
}

export async function gerarRespostaReclamacao(instituicao: Instituicao | null, r: Reclamacao) {
  if (!r.resposta || !r.respondida_em) throw new Error('A reclamação ainda não tem resposta.')
  const doc = await DocumentoPdf.criar({
    titulo: 'Resposta a reclamação',
    referencia: r.numero,
    instituicao,
    notaRodape: NOTA,
    porVias: true,
  })
  for (const via of VIAS_FISCAIS) {
    doc.iniciarVia(via)
    dadosReclamante(doc, r)
    doc.seccao('Reclamação')
    doc.campos([
      ['Número', r.numero],
      ['Recebida em', dataHora(r.recebida_em)],
      ['Assunto', NOMES_CATEGORIA[r.categoria]],
      ['Respondida em', dataHora(r.respondida_em)],
      ['Decisão', r.procedente ? 'Procedente' : 'Não procedente'],
      ['Prorrogação', r.prorrogada_em ? `Sim — ${r.motivo_prorrogacao ?? ''}` : 'Não'],
    ])
    doc.paragrafo(`Resumo da reclamação: ${r.conteudo}`, { tamanho: 9 })
    doc.seccao('Resposta')
    doc.paragrafo(r.resposta, { tamanho: 10 })
    if (r.medidas) doc.paragrafo(`Medidas tomadas: ${r.medidas}`, { tamanho: 9 })
    doc.paragrafo(
      'Se não concordar com esta resposta, pode apresentar a reclamação ao Banco de Moçambique, entidade de supervisão.',
      { tamanho: 9 },
    )
    doc.assinaturas([`Por ${instituicao?.nome ?? 'a instituição'}`, 'Recebido pelo reclamante'])
  }
  doc.guardar(`Resposta-${r.numero}.pdf`)
}
