/**
 * Utilitários para cálculos monetários com decimal.js
 * NUNCA usar number nativo para dinheiro — usar sempre Decimal
 */
import Decimal from 'decimal.js'

// Configuração global
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

export { Decimal }

/** Formata um valor monetário em MZN: "1 234,56 MT" */
export function formatMZN(valor: Decimal | number | string): string {
  const d = new Decimal(valor)
  const parts = d.toFixed(2).split('.')
  const inteiro = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')
  return `${inteiro},${parts[1]} MT`
}

/** Converte string para Decimal (aceita vírgula como separador decimal) */
export function parseMZN(valor: string): Decimal {
  const limpo = valor.replace(/\s/g, '').replace(',', '.').replace(/\s*MT\s*$/, '')
  return new Decimal(limpo)
}

/** Soma um array de Decimal */
export function somarDecimais(valores: Decimal[]): Decimal {
  return valores.reduce((acc, v) => acc.plus(v), new Decimal(0))
}

/** Arredonda para 2 casas decimais */
export function arredondar(valor: Decimal | number | string): Decimal {
  return new Decimal(valor).toDecimalPlaces(2)
}
