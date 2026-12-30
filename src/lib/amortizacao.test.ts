// Os valores esperados são os mesmos que public.simular_emprestimo devolve na base de dados
// (TAEG efectiva por TIR verificada a 30/12/2026)
// (verificado a 23/12/2026): o plano do ecrã e o plano gravado no desembolso têm de coincidir.
import { describe, expect, it } from 'vitest'
import Decimal from 'decimal.js'
import { calcularAmortizacao, taxaPorPeriodo, type MetodoJuro, type Periodicidade } from './amortizacao'

const casos: [MetodoJuro, number, number, number, Periodicidade, string, string, string, string][] = [
  // método, capital, taxa mensal, prestações, periodicidade, juros, 1.ª, última, TAEG
  ['flat', 10000, 0.05, 13, 'semanal', '1500.00', '884.61', '884.68', '188.58'],
  ['flat', 10000, 0.05, 6, 'quinzenal', '1384.62', '1897.44', '1897.42', '166.09'],
  ['flat', 10000, 0.05, 6, 'mensal', '3000.00', '2166.67', '2166.65', '153.32'],
  ['saldo_devedor', 10000, 0.05, 13, 'semanal', '807.69', '884.61', '778.12', '81.59'],
  ['saldo_devedor', 10000, 0.05, 6, 'quinzenal', '807.69', '1897.44', '1705.11', '80.97'],
  ['saldo_devedor', 25000, 0.04, 12, 'mensal', '6500.00', '3083.33', '2166.70', '60.10'],
  ['price', 10000, 0.05, 13, 'semanal', '826.21', '832.79', '832.73', '81.59'],
  ['price', 10000, 0.05, 6, 'quinzenal', '823.05', '1803.84', '1803.85', '80.97'],
  ['price', 25000, 0.04, 12, 'mensal', '6965.65', '2663.80', '2663.85', '60.10'],
]

describe('calcularAmortizacao', () => {
  it.each(casos)('%s %s %s a %s em %s prestações %s', (metodo, capital, taxa, n, per, juros, primeira, ultima, taeg) => {
    const r = calcularAmortizacao(metodo, new Decimal(capital), new Decimal(taxa), n, new Date('2027-01-01T00:00:00'), per)
    expect(r.prestacoes).toHaveLength(n)
    expect(r.totalJuros.toFixed(2)).toBe(juros)
    expect(r.prestacoes[0].total.toFixed(2)).toBe(primeira)
    expect(r.prestacoes[n - 1].total.toFixed(2)).toBe(ultima)
    expect(r.taeg.toFixed(2)).toBe(taeg)
    // o capital amortizado soma exactamente o capital concedido
    expect(r.prestacoes.reduce((s, p) => s.plus(p.capital), new Decimal(0)).toFixed(2)).toBe(new Decimal(capital).toFixed(2))
  })

  it('taxa por período: proporcional à taxa mensal', () => {
    expect(taxaPorPeriodo(new Decimal('0.05'), 'mensal').toString()).toBe('0.05')
    expect(taxaPorPeriodo(new Decimal('0.05'), 'quinzenal').toFixed(10)).toBe(new Decimal('0.6').div(26).toFixed(10))
    expect(taxaPorPeriodo(new Decimal('0.05'), 'semanal').toFixed(10)).toBe(new Decimal('0.6').div(52).toFixed(10))
  })

  it('TAN é sempre a taxa mensal × 12', () => {
    const r = calcularAmortizacao('flat', new Decimal(1000), new Decimal('0.05'), 13, new Date('2027-01-01T00:00:00'), 'semanal')
    expect(r.tan.toFixed(2)).toBe('0.60')
  })
})

describe('TAEG efectiva', () => {
  const inicio = new Date('2027-01-01T00:00:00')
  it('Price a 5% ao mês em 12 meses é 1,05^12 − 1', () => {
    const r = calcularAmortizacao('price', new Decimal(50000), new Decimal(0.05), 12, inicio, 'mensal')
    expect(r.taeg.toFixed(2)).toBe(new Decimal(1.05).pow(12).minus(1).mul(100).toFixed(2))
  })
  it.each(['flat', 'saldo_devedor', 'price'] as MetodoJuro[])('%s: a TAEG nunca fica abaixo da TAN', (m) => {
    for (const per of ['semanal', 'quinzenal', 'mensal'] as Periodicidade[]) {
      const r = calcularAmortizacao(m, new Decimal(20000), new Decimal(0.04), 10, inicio, per)
      expect(r.taeg.gte(r.tan.mul(100))).toBe(true)
    }
  })
  it('encargos pagos à cabeça aumentam a TAEG', async () => {
    const { calcularTAEG } = await import('./amortizacao')
    const r = calcularAmortizacao('price', new Decimal(10000), new Decimal(0.05), 6, inicio, 'mensal')
    expect(calcularTAEG(new Decimal(9700), r.prestacoes, 'mensal').gt(r.taeg)).toBe(true)
  })
})
