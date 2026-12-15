/**
 * Situação de cada prestação a partir das alocações dos pagamentos confirmados.
 * Os estornos entram com sinal negativo, por isso um pagamento estornado deixa
 * a prestação como estava. Valores sempre em Decimal.
 */
import { Decimal } from '@/lib/money'
import type { Prestacao } from './tipos'

export interface AlocacaoPagamento {
  prestacao_id: string
  mora: string
  juros: string
  capital: string
  pagamento: { tipo: 'normal' | 'estorno'; estado: 'pendente' | 'confirmado' | 'estornado' } | null
}

export type EstadoPrestacao = 'paga' | 'parcial' | 'vencida' | 'por_vencer'

export interface SituacaoPrestacao {
  pago: Decimal
  emAberto: Decimal
  estado: EstadoPrestacao
}

export const NOMES_ESTADO_PRESTACAO: Record<EstadoPrestacao, string> = {
  paga: 'Paga',
  parcial: 'Parcial',
  vencida: 'Vencida',
  por_vencer: 'Por vencer',
}

export const CORES_ESTADO_PRESTACAO: Record<EstadoPrestacao, string> = {
  paga: 'bg-primary-soft text-primary-soft-foreground',
  parcial: 'bg-dourado/15 text-foreground',
  vencida: 'bg-destructive/15 text-destructive',
  por_vencer: 'bg-muted text-muted-foreground',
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
  for (const a of alocacoes) {
    if (!a.pagamento || a.pagamento.estado === 'pendente') continue
    const valor = new Decimal(a.mora).plus(a.juros).plus(a.capital)
    const sinal = a.pagamento.tipo === 'estorno' ? valor.neg() : valor
    pagoPorPrestacao.set(a.prestacao_id, (pagoPorPrestacao.get(a.prestacao_id) ?? new Decimal(0)).plus(sinal))
  }

  const resultado = new Map<string, SituacaoPrestacao>()
  for (const p of prestacoes) {
    const devido = new Decimal(p.total).plus(p.mora_devida ?? 0)
    const pago = Decimal.max(pagoPorPrestacao.get(p.id) ?? new Decimal(0), 0)
    const emAberto = Decimal.max(devido.minus(pago), 0)
    let estado: EstadoPrestacao
    if (emAberto.isZero()) estado = 'paga'
    else if (pago.gt(0)) estado = 'parcial'
    else if (p.data_vencimento < hoje) estado = 'vencida'
    else estado = 'por_vencer'
    resultado.set(p.id, { pago, emAberto, estado })
  }
  return resultado
}
