/**
 * Situação de cada prestação a partir das alocações dos pagamentos confirmados.
 * Os estornos entram com sinal negativo, por isso um pagamento estornado deixa
 * a prestação como estava. Valores sempre em Decimal.
 */
import { Decimal } from '@/lib/money'
import { calcularAmortizacao, type Periodicidade } from '@/lib/amortizacao'
import type { Emprestimo, Prestacao } from './tipos'

export interface AlocacaoPagamento {
  prestacao_id: string
  mora: string
  juros: string
  capital: string
  pagamento: { tipo: 'normal' | 'estorno'; estado: 'pendente' | 'confirmado' | 'estornado' } | null
}

export type EstadoPrestacao = 'paga' | 'parcial' | 'vencida' | 'por_vencer' | 'substituida'

export interface SituacaoPrestacao {
  pago: Decimal
  /** Parte dos juros já recebida (líquida de estornos) */
  jurosPagos: Decimal
  /** Parte do capital já recebida (líquida de estornos) */
  capitalPago: Decimal
  emAberto: Decimal
  estado: EstadoPrestacao
}

export const NOMES_ESTADO_PRESTACAO: Record<EstadoPrestacao, string> = {
  paga: 'Paga',
  parcial: 'Parcial',
  vencida: 'Vencida',
  por_vencer: 'Por vencer',
  substituida: 'Substituída',
}

export const CORES_ESTADO_PRESTACAO: Record<EstadoPrestacao, string> = {
  paga: 'bg-primary-soft text-primary-soft-foreground',
  parcial: 'bg-dourado/15 text-foreground',
  vencida: 'bg-destructive/15 text-destructive',
  por_vencer: 'bg-muted text-muted-foreground',
  substituida: 'bg-muted text-muted-foreground line-through',
}

/** Data de hoje (aaaa-mm-dd) no fuso local */
export function hojeIso(agora: Date = new Date()): string {
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  const d = String(agora.getDate()).padStart(2, '0')
  return `${agora.getFullYear()}-${m}-${d}`
}

export function situacaoPrestacoes(
  prestacoes: Prestacao[],
  alocacoes: AlocacaoPagamento[],
  hoje: string = hojeIso(),
): Map<string, SituacaoPrestacao> {
  const pagoPorPrestacao = new Map<string, Decimal>()
  const jurosPorPrestacao = new Map<string, Decimal>()
  const capitalPorPrestacao = new Map<string, Decimal>()
  for (const a of alocacoes) {
    if (!a.pagamento || a.pagamento.estado === 'pendente') continue
    const sinal = a.pagamento.tipo === 'estorno' ? -1 : 1
    const valor = new Decimal(a.mora).plus(a.juros).plus(a.capital).mul(sinal)
    pagoPorPrestacao.set(a.prestacao_id, (pagoPorPrestacao.get(a.prestacao_id) ?? new Decimal(0)).plus(valor))
    jurosPorPrestacao.set(a.prestacao_id, (jurosPorPrestacao.get(a.prestacao_id) ?? new Decimal(0)).plus(new Decimal(a.juros).mul(sinal)))
    capitalPorPrestacao.set(a.prestacao_id, (capitalPorPrestacao.get(a.prestacao_id) ?? new Decimal(0)).plus(new Decimal(a.capital).mul(sinal)))
  }

  const resultado = new Map<string, SituacaoPrestacao>()
  for (const p of prestacoes) {
    const devido = new Decimal(p.total).plus(p.mora_devida ?? 0)
    const pago = Decimal.max(pagoPorPrestacao.get(p.id) ?? new Decimal(0), 0)
    // substituída por uma renegociação: o que faltava passou para as prestações novas
    const emAberto = p.substituida_em ? new Decimal(0) : Decimal.max(devido.minus(pago), 0)
    let estado: EstadoPrestacao
    if (p.substituida_em) estado = 'substituida'
    else if (emAberto.isZero()) estado = 'paga'
    else if (pago.gt(0)) estado = 'parcial'
    else if (p.data_vencimento < hoje) estado = 'vencida'
    else estado = 'por_vencer'
    const jurosPagos = Decimal.max(jurosPorPrestacao.get(p.id) ?? new Decimal(0), 0)
    const capitalPago = Decimal.max(capitalPorPrestacao.get(p.id) ?? new Decimal(0), 0)
    resultado.set(p.id, { pago, jurosPagos, capitalPago, emAberto, estado })
  }
  return resultado
}

/** Data fixa: os juros totais não dependem da data de início do plano */
const INICIO_REFERENCIA = new Date(2026, 0, 1)

/** Ganho previsto (juros) pelas condições do empréstimo, mesmo antes do desembolso */
export function jurosPrevistos(e: Pick<Emprestimo, 'metodo_amortizacao' | 'valor_principal' | 'taxa_mensal' | 'prazo_prestacoes' | 'periodicidade'>): Decimal {
  try {
    return calcularAmortizacao(
      e.metodo_amortizacao,
      new Decimal(e.valor_principal),
      new Decimal(e.taxa_mensal),
      e.prazo_prestacoes,
      INICIO_REFERENCIA,
      e.periodicidade as Periodicidade,
    ).totalJuros
  } catch {
    return new Decimal(0)
  }
}

export interface ResumoGanho {
  capital: Decimal
  juros: Decimal
  totalReceber: Decimal
  pago: Decimal
  jurosRecebidos: Decimal
  emDivida: Decimal
}

/** Totais do plano: o ganho da instituição são os juros. As prestações substituídas contam só pelo que foi pago. */
export function resumoGanho(prestacoes: Prestacao[], situacao: Map<string, SituacaoPrestacao>): ResumoGanho {
  const zero = new Decimal(0)
  return prestacoes.reduce<ResumoGanho>(
    (r, p) => {
      const s = situacao.get(p.id)
      // das prestações substituídas só conta o que foi efectivamente pago
      if (p.substituida_em) {
        return {
          capital: r.capital.plus(s?.capitalPago ?? 0),
          juros: r.juros.plus(s?.jurosPagos ?? 0),
          totalReceber: r.totalReceber.plus(s?.pago ?? 0),
          pago: r.pago.plus(s?.pago ?? 0),
          jurosRecebidos: r.jurosRecebidos.plus(s?.jurosPagos ?? 0),
          emDivida: r.emDivida,
        }
      }
      return {
        capital: r.capital.plus(p.capital),
        juros: r.juros.plus(p.juros),
        totalReceber: r.totalReceber.plus(p.total),
        pago: r.pago.plus(s?.pago ?? 0),
        jurosRecebidos: r.jurosRecebidos.plus(s?.jurosPagos ?? 0),
        emDivida: r.emDivida.plus(s?.emAberto ?? p.total),
      }
    },
    { capital: zero, juros: zero, totalReceber: zero, pago: zero, jurosRecebidos: zero, emDivida: zero },
  )
}
