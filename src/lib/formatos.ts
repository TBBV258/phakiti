// Formatação de datas, números e percentagens para mostrar no ecrã (pt-MZ).
// Dinheiro: usar formatMZN de '@/lib/money'.
import Decimal from 'decimal.js'

const SO_DATA = /^\d{4}-\d{2}-\d{2}$/

/** "23/12/2026". Aceita data simples (AAAA-MM-DD, sem mudar de dia pelo fuso) ou data e hora ISO. */
export function formatarData(iso: string | null | undefined): string {
  if (!iso) return '—'
  if (SO_DATA.test(iso)) {
    const [a, m, d] = iso.split('-')
    return `${d}/${m}/${a}`
  }
  return new Date(iso).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** "23/12/2026, 14:05" */
export function formatarDataHoraCurta(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** "1 234" */
export function formatarNumero(n: number | string): string {
  return Number(n).toLocaleString('pt-MZ')
}

/** Fracção (0,0437) → "4,37%" */
export function formatarPercentagem(fraccao: number | string, casas = 2): string {
  return `${new Decimal(fraccao).mul(100).toFixed(casas).replace('.', ',')}%`
}

/** Fracção (0,05) → texto para um campo de formulário em percentagem ("5") */
export function fraccaoParaCampoPercentagem(fraccao: number | string): string {
  return new Decimal(fraccao).mul(100).toDecimalPlaces(4).toString().replace('.', ',')
}

/** Hoje no fuso de Maputo, AAAA-MM-DD (para campos type="date") */
export function hojeMaputo(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Maputo' })
}
