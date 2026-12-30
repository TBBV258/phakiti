/** Documentos de crédito em PDF, sobre o modelo comum de src/lib/pdf.ts */
import { DocumentoPdf, dataPdf, type LinhaTabela } from '@/lib/pdf'
import { Decimal, formatMZN } from '@/lib/money'
import { taxaPorPeriodo, type PlanoAmortizacao } from '@/lib/amortizacao'
import type { Instituicao } from '@/lib/tipos'
import { NOMES_ESTADO_EMPRESTIMO, NOMES_METODO, type Emprestimo, type PeriodicidadePrestacao, type Prestacao } from './tipos'
import { NOMES_ESTADO_PRESTACAO, resumoGanho, type SituacaoPrestacao } from './situacao'

export const NOMES_PERIODICIDADE: Record<PeriodicidadePrestacao, string> = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
  unico: 'Prestação única',
}

const nomeFicheiro = (base: string, ref?: string | null) =>
  `${base}${ref ? `-${ref}` : ''}.pdf`.replace(/[^\w.-]+/g, '_')

/** FINC — Ficha de Informação Normalizada de Crédito (simulação antes do pedido) */
export async function gerarFinc(dados: {
  instituicao: Instituicao | null
  cliente: string | null
  produto: string
  metodo: keyof typeof NOMES_METODO
  periodicidade: PeriodicidadePrestacao
  capital: Decimal
  prazo: number
  taxaMensal: Decimal
  plano: PlanoAmortizacao
}) {
  const doc = await DocumentoPdf.criar({
    titulo: 'FINC - Ficha de Informação Normalizada de Crédito',
    subtitulo: 'Simulação indicativa. As condições finais constam do contrato de crédito.',
    instituicao: dados.instituicao,
    // TODO(confirmar): modelo oficial da FINC e campos obrigatórios exigidos pelo Banco de Moçambique
    notaRodape: 'Simulação indicativa, sem valor contratual. As condições finais constam do contrato de crédito.',
  })

  doc.seccao('Identificação')
  doc.campos([
    ['Cliente', dados.cliente ?? 'Não indicado'],
    ['Produto', dados.produto],
  ])

  doc.seccao('Condições do crédito')
  doc.campos(
    [
      ['Montante', formatMZN(dados.capital)],
      ['Prazo', `${dados.prazo} prestações`],
      ['Periodicidade', NOMES_PERIODICIDADE[dados.periodicidade]],
      ['Método de amortização', NOMES_METODO[dados.metodo]],
      ['Taxa de juro mensal', `${dados.taxaMensal.mul(100).toFixed(2).replace('.', ',')}%`],
      ...(dados.periodicidade === 'semanal' || dados.periodicidade === 'quinzenal'
        ? [['Taxa de juro por prestação', `${taxaPorPeriodo(dados.taxaMensal, dados.periodicidade).mul(100).toFixed(4).replace('.', ',')}%`] as [string, string]]
        : []),
      ['TAN', `${dados.plano.tan.mul(100).toFixed(2).replace('.', ',')}%`],
      ['TAEG', `${dados.plano.taeg.toFixed(2).replace('.', ',')}%`],
      ['Total de juros', formatMZN(dados.plano.totalJuros)],
    ],
    2,
  )
  doc.destaque('Montante total a pagar', formatMZN(dados.plano.totalPagar))

  doc.seccao('Plano de prestações')
  doc.tabela(
    [
      { titulo: 'N.º', largura: 12 },
      { titulo: 'Vencimento', largura: 30 },
      { titulo: 'Capital', largura: 38, alinhar: 'right' },
      { titulo: 'Juros', largura: 38, alinhar: 'right' },
      { titulo: 'Prestação', largura: 42, alinhar: 'right' },
    ],
    dados.plano.prestacoes.map((p) => ({
      celulas: [String(p.numero), dataPdf(p.dataVencimento), formatMZN(p.capital), formatMZN(p.juros), formatMZN(p.total)],
    })),
  )
  doc.paragrafo(
    'Valores calculados sem encargos adicionais (comissões, seguros ou impostos). A TAEG é a taxa anual efectiva das prestações (TIR anualizada).',
    { tamanho: 7.5 },
  )
  doc.assinaturas(['O cliente', 'Pela instituição'])
  doc.guardar(nomeFicheiro('FINC', dados.cliente))
}

/** Plano de prestações de um empréstimo já desembolsado, com a situação de cada prestação */
export async function gerarPlanoPrestacoes(dados: {
  instituicao: Instituicao | null
  emprestimo: Emprestimo
  prestacoes: Prestacao[]
  situacao: Map<string, SituacaoPrestacao>
}) {
  const { emprestimo: e } = dados
  const destinatario = e.cliente?.nome ?? e.grupo?.nome ?? '-'
  const doc = await DocumentoPdf.criar({
    titulo: 'Plano de prestações',
    subtitulo: `Situação à data de emissão. Estado do empréstimo: ${NOMES_ESTADO_EMPRESTIMO[e.estado]}.`,
    referencia: e.numero ?? undefined,
    instituicao: dados.instituicao,
  })

  doc.seccao('Empréstimo')
  doc.campos([
    [e.grupo ? 'Grupo' : 'Cliente', destinatario],
    ['Produto', e.produto?.nome ?? '-'],
    ['Montante', formatMZN(new Decimal(e.valor_principal))],
    ['Taxa de juro mensal', `${new Decimal(e.taxa_mensal).mul(100).toFixed(2).replace('.', ',')}%`],
    ['Método', NOMES_METODO[e.metodo_amortizacao]],
    ['Periodicidade', NOMES_PERIODICIDADE[e.periodicidade]],
    ['Desembolso', e.desembolsado_em ? dataPdf(e.desembolsado_em) : '-'],
    ['Prazo', `${e.prazo_prestacoes} prestações`],
  ])

  // as prestações substituídas por renegociação contam só pelo que foi pago
  const resumo = resumoGanho(dados.prestacoes, dados.situacao)
  const linhas: LinhaTabela[] = dados.prestacoes.map((p) => {
    const s = dados.situacao.get(p.id)
    return {
      celulas: [
        String(p.numero),
        dataPdf(p.data_vencimento),
        formatMZN(new Decimal(p.capital)),
        formatMZN(new Decimal(p.juros)),
        formatMZN(new Decimal(p.total)),
        formatMZN(s?.pago ?? 0),
        s ? NOMES_ESTADO_PRESTACAO[s.estado] : '-',
      ],
      destaque: s?.estado === 'vencida' ? 'negativo' : undefined,
    }
  })
  linhas.push({
    celulas: ['', 'Total', formatMZN(resumo.capital), formatMZN(resumo.juros), formatMZN(resumo.totalReceber), formatMZN(resumo.pago), ''],
    negrito: true,
  })

  doc.seccao('Prestações')
  doc.tabela(
    [
      { titulo: 'N.º', largura: 10 },
      { titulo: 'Vencimento', largura: 24 },
      { titulo: 'Capital', largura: 28, alinhar: 'right' },
      { titulo: 'Juros', largura: 26, alinhar: 'right' },
      { titulo: 'Prestação', largura: 30, alinhar: 'right' },
      { titulo: 'Pago', largura: 30, alinhar: 'right' },
      { titulo: 'Situação', largura: 22 },
    ],
    linhas,
  )
  if (dados.prestacoes.some((p) => p.substituida_em)) {
    doc.paragrafo('As prestações "Substituída" foram trocadas por prestações novas numa renegociação aprovada; nos totais contam só pelo valor pago.')
  }
  doc.destaque('Ganho previsto (juros)', formatMZN(resumo.juros))
  doc.destaque('Valor em dívida', formatMZN(resumo.emDivida))
  doc.guardar(nomeFicheiro('Plano-prestacoes', e.numero ?? e.id.slice(0, 8)))
}
