/** Acordo de pagamento em PDF (Original para o cliente, Duplicado para o arquivo) */
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { DocumentoPdf, VIAS_FISCAIS, dataPdf, type LinhaTabela } from '@/lib/pdf'
import { Decimal, formatMZN } from '@/lib/money'
import type { Instituicao } from '@/lib/tipos'
import { NOMES_PERIODICIDADE_ACORDO, type AcordoPagamento } from './tipos'

interface DadosDevedor {
  numero: string | null
  valor_principal: string
  desembolsado_em: string | null
  cliente: { nome: string; bi_numero: string | null; nuit: string | null; telefone: string | null; morada: string | null; bairro: string | null; distrito: string | null } | null
  grupo: { nome: string } | null
}

async function devedor(emprestimoId: string): Promise<DadosDevedor> {
  const { data, error } = await supabase
    .from('emprestimos')
    .select('numero, valor_principal, desembolsado_em, cliente:clientes(nome, bi_numero, nuit, telefone, morada, bairro, distrito), grupo:grupos(nome)')
    .eq('id', emprestimoId)
    .single()
  if (error) throw erroBD(error)
  return data as unknown as DadosDevedor
}

export async function gerarAcordoPdf(dados: { instituicao: Instituicao | null; acordo: AcordoPagamento }) {
  const { acordo: a, instituicao } = dados
  const d = await devedor(a.emprestimo_id)
  const nome = d.cliente?.nome ?? d.grupo?.nome ?? '-'
  const nomeInstituicao = instituicao?.nome ?? 'a instituição'
  const ref = d.numero ?? a.emprestimo_id.slice(0, 8)
  const endereco = [d.cliente?.morada, d.cliente?.bairro, d.cliente?.distrito].filter(Boolean).join(', ')

  const doc = await DocumentoPdf.criar({
    titulo: 'Acordo de pagamento',
    subtitulo: 'Reconhecimento de dívida e plano de regularização do valor em atraso.',
    referencia: `Empréstimo ${ref}`,
    instituicao,
    // TODO(confirmar): minuta jurídica revista por advogado (reconhecimento de dívida, foro, testemunhas)
    notaRodape: 'Acordo de pagamento celebrado entre a instituição e o cliente identificados acima.',
    porVias: true,
  })

  const linhas: LinhaTabela[] = a.prestacoes.map((p) => ({
    celulas: [p.numero === 0 ? 'Entrada' : String(p.numero), dataPdf(p.data_vencimento), formatMZN(new Decimal(p.valor))],
  }))
  linhas.push({ celulas: ['', 'Total', formatMZN(new Decimal(a.valor_acordado))], negrito: true })

  for (const via of VIAS_FISCAIS) {
    doc.iniciarVia(via)
    doc.seccao('Partes')
    doc.campos([
      ['Credor', nomeInstituicao],
      ['NUIT do credor', instituicao?.nuit ?? '-'],
      [d.grupo ? 'Grupo devedor' : 'Devedor', nome],
      ['BI', d.cliente?.bi_numero ?? '-'],
      ['NUIT', d.cliente?.nuit ?? '-'],
      ['Telefone', d.cliente?.telefone ?? '-'],
      ['Morada', endereco || '-'],
      ['Data do acordo', dataPdf(a.criado_em)],
    ])

    doc.seccao('Dívida reconhecida')
    doc.campos([
      ['Empréstimo', ref],
      ['Capital concedido', formatMZN(new Decimal(d.valor_principal))],
      ['Desembolso', d.desembolsado_em ? dataPdf(d.desembolsado_em) : '-'],
      ['Valor em atraso acordado', formatMZN(new Decimal(a.valor_acordado))],
      ['Entrada', formatMZN(new Decimal(a.entrada))],
      ['Prestações do acordo', `${a.numero_prestacoes} (${NOMES_PERIODICIDADE_ACORDO[a.periodicidade].toLowerCase()})`],
    ])

    doc.seccao('Plano de pagamento')
    doc.tabela(
      [
        { titulo: 'N.º', largura: 30 },
        { titulo: 'Data limite', largura: 60 },
        { titulo: 'Valor', largura: 80, alinhar: 'right' },
      ],
      linhas,
    )

    doc.seccao('Condições')
    const clausulas = [
      `1. ${nome} reconhece dever a ${nomeInstituicao} o valor em atraso de ${formatMZN(new Decimal(a.valor_acordado))} no empréstimo ${ref}, à data deste acordo, e compromete-se a pagá-lo nas datas do plano acima.`,
      '2. Este acordo não altera o contrato de crédito. As prestações normais do contrato que vencerem durante o acordo continuam devidas nas suas datas.',
      a.suspender_mora
        ? '3. Enquanto o acordo for cumprido, a instituição não conta juros de mora sobre as prestações em atraso.'
        : '3. Os juros de mora continuam a contar nos termos do contrato e da lei, até ao limite de 2% previsto no Aviso n.º 8/GBM/2021.',
      `4. Se um pagamento do plano não for feito até ${a.dias_tolerancia} dia(s) depois da data limite, o acordo fica sem efeito e a instituição retoma a cobrança de todos os valores em dívida.`,
      '5. Os pagamentos são feitos pelos meios habituais da instituição e cada um tem recibo.',
      '6. Feito em dois exemplares de igual valor: o Original fica com o devedor e o Duplicado com a instituição.',
    ]
    for (const c of clausulas) doc.paragrafo(c, { tamanho: 9 })
    if (a.observacoes) doc.paragrafo(`Observações: ${a.observacoes}`, { tamanho: 9 })

    doc.assinaturas(['O devedor', `Por ${nomeInstituicao}`])
  }
  doc.guardar(`Acordo-pagamento-${ref}.pdf`)
}
