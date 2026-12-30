/** Recibo de pagamento em PDF, sobre o modelo comum de src/lib/pdf.ts */
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { CORES_PDF, DocumentoPdf, VIAS_FISCAIS, dataPdf } from '@/lib/pdf'
import { Decimal, formatMZN } from '@/lib/money'
import type { Instituicao } from '@/lib/tipos'
import type { Pagamento } from './tipos'

interface AlocacaoRecibo {
  mora: string
  juros: string
  capital: string
  prestacao: { numero: number; data_vencimento: string } | null
}

async function alocacoesDoPagamento(pagamentoId: string): Promise<AlocacaoRecibo[]> {
  const { data, error } = await supabase
    .from('pagamento_alocacoes')
    // há duas ligações a prestacoes; usa a que inclui a instituição
    .select('mora, juros, capital, prestacao:prestacoes!pagamento_alocacoes_prestacao_id_instituicao_id_fkey(numero, data_vencimento)')
    .eq('pagamento_id', pagamentoId)
  if (error) throw erroBD(error)
  return ((data ?? []) as unknown as AlocacaoRecibo[]).sort(
    (a, b) => (a.prestacao?.numero ?? 0) - (b.prestacao?.numero ?? 0),
  )
}

export async function gerarRecibo(dados: {
  instituicao: Instituicao | null
  pagamento: Pagamento
  recibo: { numero: string; emitido_em: string }
}) {
  const { pagamento: p, recibo } = dados
  const alocacoes = await alocacoesDoPagamento(p.id)
  const pagador = p.emprestimo?.cliente?.nome ?? p.emprestimo?.grupo?.nome ?? '-'

  const doc = await DocumentoPdf.criar({
    titulo: 'Recibo de pagamento',
    subtitulo:
      p.estado === 'estornado'
        ? `ANULADO: este pagamento foi estornado${p.motivo_estorno ? ` (${p.motivo_estorno})` : ''}.`
        : 'Comprovativo de recebimento de prestação de crédito.',
    referencia: `N.º ${recibo.numero}`,
    instituicao: dados.instituicao,
    // TODO(confirmar): requisitos fiscais do recibo (série, IVA/isenção, menções obrigatórias)
    notaRodape: 'Guarde este recibo. Para qualquer divergência, contacte a instituição.',
    porVias: true,
  })

  // Original para o cliente, duplicado para o arquivo da instituição
  for (const via of VIAS_FISCAIS) {
    doc.iniciarVia(via)
    doc.seccao('Dados do pagamento')
    doc.campos([
      ['Recebido de', pagador],
      ['Empréstimo', p.emprestimo?.numero ?? p.emprestimo_id.slice(0, 8)],
      ['Data do pagamento', dataPdf(p.data_pagamento)],
      ['Data de emissão', dataPdf(recibo.emitido_em)],
      ['Referência', p.referencia_externa ?? '-'],
      ['Estado', p.estado === 'estornado' ? 'Estornado (anulado)' : 'Confirmado'],
    ])
    doc.destaque('Valor recebido', formatMZN(new Decimal(p.valor)))

    if (alocacoes.length > 0) {
      doc.seccao('Imputação às prestações')
      const total = alocacoes.reduce(
        (s, a) => ({
          mora: s.mora.plus(a.mora),
          juros: s.juros.plus(a.juros),
          capital: s.capital.plus(a.capital),
        }),
        { mora: new Decimal(0), juros: new Decimal(0), capital: new Decimal(0) },
      )
      doc.tabela(
        [
          { titulo: 'Prestação', largura: 22 },
          { titulo: 'Vencimento', largura: 28 },
          { titulo: 'Mora', largura: 30, alinhar: 'right' },
          { titulo: 'Juros', largura: 30, alinhar: 'right' },
          { titulo: 'Capital', largura: 30, alinhar: 'right' },
          { titulo: 'Total', largura: 32, alinhar: 'right' },
        ],
        [
          ...alocacoes.map((a) => ({
            celulas: [
              a.prestacao ? `N.º ${a.prestacao.numero}` : '-',
              a.prestacao ? dataPdf(a.prestacao.data_vencimento) : '-',
              formatMZN(new Decimal(a.mora)),
              formatMZN(new Decimal(a.juros)),
              formatMZN(new Decimal(a.capital)),
              formatMZN(new Decimal(a.mora).plus(a.juros).plus(a.capital)),
            ],
          })),
          {
            celulas: ['Total', '', formatMZN(total.mora), formatMZN(total.juros), formatMZN(total.capital), formatMZN(total.mora.plus(total.juros).plus(total.capital))],
            negrito: true,
          },
        ],
      )
    }

    if (p.estado === 'estornado') {
      doc.paragrafo('Este recibo não é válido como prova de pagamento: o valor foi estornado.', {
        negrito: true,
        cor: CORES_PDF.negativo,
      })
    }
    doc.assinaturas(['O cliente', 'O caixa / pela instituição'])
  }
  doc.guardar(`Recibo-${recibo.numero}.pdf`)
}
