// Fase 9: casos limite de arredondamento.
// Os valores esperados foram obtidos de public.simular_emprestimo na base de dados (23/12/2026),
// com início a 01/01/2027: o plano mostrado no ecrã tem de coincidir, centavo a centavo,
// com o plano que o desembolso grava.
import { describe, expect, it } from 'vitest'
import Decimal from 'decimal.js'
import { calcularAmortizacao, inicioDoPlano, type MetodoJuro, type Periodicidade } from './amortizacao'

// método, capital, taxa mensal, prestações, periodicidade, total de juros, TAEG,
// prestações "data/capital/juros/total" separadas por espaço
type Caso = [MetodoJuro, number, number, number, Periodicidade, string, string, string]

const completos: Caso[] = [
  // capital minúsculo: o resto do arredondamento vai para a última prestação
  ['flat', 0.10, 0.05, 3, 'mensal', '0.02', '203.76', '2027-01-01/0.03/0.01/0.04 2027-01-31/0.03/0.01/0.04 2027-03-02/0.04/0.00/0.04'],
  ['saldo_devedor', 0.10, 0.05, 3, 'mensal', '0.01', '78.05', '2027-01-01/0.03/0.01/0.04 2027-01-31/0.03/0.00/0.03 2027-03-02/0.04/0.00/0.04'],
  ['price', 0.10, 0.05, 3, 'mensal', '0.01', '82.96', '2027-01-01/0.03/0.01/0.04 2027-01-31/0.04/0.00/0.04 2027-03-02/0.03/0.00/0.03'],
  ['flat', 1.00, 0.05, 12, 'mensal', '0.60', '149.48', '2027-01-01/0.08/0.05/0.13 2027-01-31/0.08/0.05/0.13 2027-03-02/0.08/0.05/0.13 2027-04-01/0.08/0.05/0.13 2027-05-01/0.08/0.05/0.13 2027-05-31/0.08/0.05/0.13 2027-06-30/0.08/0.05/0.13 2027-07-30/0.08/0.05/0.13 2027-08-29/0.08/0.05/0.13 2027-09-28/0.08/0.05/0.13 2027-10-28/0.08/0.05/0.13 2027-11-27/0.12/0.05/0.17'],
  ['saldo_devedor', 1.00, 0.05, 12, 'mensal', '0.34', '80.72', '2027-01-01/0.08/0.05/0.13 2027-01-31/0.08/0.05/0.13 2027-03-02/0.08/0.04/0.12 2027-04-01/0.08/0.04/0.12 2027-05-01/0.08/0.03/0.11 2027-05-31/0.08/0.03/0.11 2027-06-30/0.08/0.03/0.11 2027-07-30/0.08/0.02/0.10 2027-08-29/0.08/0.02/0.10 2027-09-28/0.08/0.01/0.09 2027-10-28/0.08/0.01/0.09 2027-11-27/0.12/0.01/0.13'],
  ['price', 1.00, 0.05, 12, 'mensal', '0.37', '80.58', '2027-01-01/0.06/0.05/0.11 2027-01-31/0.06/0.05/0.11 2027-03-02/0.07/0.04/0.11 2027-04-01/0.07/0.04/0.11 2027-05-01/0.07/0.04/0.11 2027-05-31/0.08/0.03/0.11 2027-06-30/0.08/0.03/0.11 2027-07-30/0.08/0.03/0.11 2027-08-29/0.09/0.02/0.11 2027-09-28/0.09/0.02/0.11 2027-10-28/0.10/0.01/0.11 2027-11-27/0.15/0.01/0.16'],
  // taxa zero com dízima (100 ÷ 7)
  ['flat', 100, 0, 7, 'semanal', '0.00', '0.00', '2027-01-01/14.29/0.00/14.29 2027-01-08/14.29/0.00/14.29 2027-01-15/14.29/0.00/14.29 2027-01-22/14.29/0.00/14.29 2027-01-29/14.29/0.00/14.29 2027-02-05/14.29/0.00/14.29 2027-02-12/14.26/0.00/14.26'],
  ['saldo_devedor', 100, 0, 7, 'semanal', '0.00', '0.00', '2027-01-01/14.29/0.00/14.29 2027-01-08/14.29/0.00/14.29 2027-01-15/14.29/0.00/14.29 2027-01-22/14.29/0.00/14.29 2027-01-29/14.29/0.00/14.29 2027-02-05/14.29/0.00/14.29 2027-02-12/14.26/0.00/14.26'],
  ['price', 100, 0, 7, 'semanal', '0.00', '0.00', '2027-01-01/14.29/0.00/14.29 2027-01-08/14.29/0.00/14.29 2027-01-15/14.29/0.00/14.29 2027-01-22/14.29/0.00/14.29 2027-01-29/14.29/0.00/14.29 2027-02-05/14.29/0.00/14.29 2027-02-12/14.26/0.00/14.26'],
  // capital com cêntimos e taxa com três casas
  ['flat', 1234.57, 0.035, 7, 'mensal', '302.47', '96.69', '2027-01-01/176.37/43.21/219.58 2027-01-31/176.37/43.21/219.58 2027-03-02/176.37/43.21/219.58 2027-04-01/176.37/43.21/219.58 2027-05-01/176.37/43.21/219.58 2027-05-31/176.37/43.21/219.58 2027-06-30/176.35/43.21/219.56'],
  ['saldo_devedor', 1234.57, 0.035, 7, 'mensal', '172.84', '51.11', '2027-01-01/176.37/43.21/219.58 2027-01-31/176.37/37.04/213.41 2027-03-02/176.37/30.86/207.23 2027-04-01/176.37/24.69/201.06 2027-05-01/176.37/18.52/194.89 2027-05-31/176.37/12.35/188.72 2027-06-30/176.35/6.17/182.52'],
  ['price', 1234.57, 0.035, 7, 'mensal', '178.79', '51.11', '2027-01-01/158.70/43.21/201.91 2027-01-31/164.25/37.66/201.91 2027-03-02/170.00/31.91/201.91 2027-04-01/175.95/25.96/201.91 2027-05-01/182.11/19.80/201.91 2027-05-31/188.49/13.42/201.91 2027-06-30/195.07/6.83/201.90'],
  // pagamento único
  ['flat', 999.99, 0.15, 1, 'unico', '150.00', '435.03', '2027-01-01/999.99/150.00/1149.99'],
  ['saldo_devedor', 999.99, 0.15, 1, 'unico', '150.00', '435.03', '2027-01-01/999.99/150.00/1149.99'],
  ['price', 999.99, 0.15, 1, 'unico', '150.00', '435.03', '2027-01-01/999.99/150.00/1149.99'],
  // quinzenal com taxa de quatro casas
  ['flat', 5000, 0.0333, 9, 'quinzenal', '691.62', '98.53', '2027-01-01/555.56/76.85/632.41 2027-01-15/555.56/76.85/632.41 2027-01-29/555.56/76.85/632.41 2027-02-12/555.56/76.85/632.41 2027-02-26/555.56/76.85/632.41 2027-03-12/555.56/76.85/632.41 2027-03-26/555.56/76.85/632.41 2027-04-09/555.56/76.85/632.41 2027-04-23/555.52/76.82/632.34'],
  ['saldo_devedor', 5000, 0.0333, 9, 'quinzenal', '384.23', '48.67', '2027-01-01/555.56/76.85/632.41 2027-01-15/555.56/68.31/623.87 2027-01-29/555.56/59.77/615.33 2027-02-12/555.56/51.23/606.79 2027-02-26/555.56/42.69/598.25 2027-03-12/555.56/34.15/589.71 2027-03-26/555.56/25.61/581.17 2027-04-09/555.56/17.08/572.64 2027-04-23/555.52/8.54/564.06'],
  ['price', 5000, 0.0333, 9, 'quinzenal', '392.05', '48.67', '2027-01-01/522.27/76.85/599.12 2027-01-15/530.30/68.82/599.12 2027-01-29/538.45/60.67/599.12 2027-02-12/546.73/52.39/599.12 2027-02-26/555.13/43.99/599.12 2027-03-12/563.66/35.46/599.12 2027-03-26/572.32/26.80/599.12 2027-04-09/581.12/18.00/599.12 2027-04-23/590.02/9.07/599.09'],
  // semanal com capital em dízima
  ['flat', 333.33, 0.07, 13, 'semanal', '70.00', '329.13', '2027-01-01/25.64/5.38/31.02 2027-01-08/25.64/5.38/31.02 2027-01-15/25.64/5.38/31.02 2027-01-22/25.64/5.38/31.02 2027-01-29/25.64/5.38/31.02 2027-02-05/25.64/5.38/31.02 2027-02-12/25.64/5.38/31.02 2027-02-19/25.64/5.38/31.02 2027-02-26/25.64/5.38/31.02 2027-03-05/25.64/5.38/31.02 2027-03-12/25.64/5.38/31.02 2027-03-19/25.64/5.38/31.02 2027-03-26/25.65/5.44/31.09'],
  ['saldo_devedor', 333.33, 0.07, 13, 'semanal', '37.69', '130.07', '2027-01-01/25.64/5.38/31.02 2027-01-08/25.64/4.97/30.61 2027-01-15/25.64/4.56/30.20 2027-01-22/25.64/4.14/29.78 2027-01-29/25.64/3.73/29.37 2027-02-05/25.64/3.31/28.95 2027-02-12/25.64/2.90/28.54 2027-02-19/25.64/2.49/28.13 2027-02-26/25.64/2.07/27.71 2027-03-05/25.64/1.66/27.30 2027-03-12/25.64/1.24/26.88 2027-03-19/25.64/0.83/26.47 2027-03-26/25.65/0.41/26.06'],
  ['price', 333.33, 0.07, 13, 'semanal', '38.92', '130.16', '2027-01-01/23.25/5.38/28.63 2027-01-08/23.62/5.01/28.63 2027-01-15/24.00/4.63/28.63 2027-01-22/24.39/4.24/28.63 2027-01-29/24.78/3.85/28.63 2027-02-05/25.18/3.45/28.63 2027-02-12/25.59/3.04/28.63 2027-02-19/26.00/2.63/28.63 2027-02-26/26.42/2.21/28.63 2027-03-05/26.85/1.78/28.63 2027-03-12/27.29/1.34/28.63 2027-03-19/27.73/0.90/28.63 2027-03-26/28.23/0.46/28.69'],
]

// 10 milhões a 60 meses: compara totais, primeira e última prestação
const grandes: [MetodoJuro, string, string, string, string][] = [
  // método, total de juros, TAEG, primeira "capital/juros/total", última "capital/juros/total"
  ['flat', '30000000.00', '113.28', '166666.67/500000.00/666666.67', '166666.47/500000.00/666666.47'],
  ['saldo_devedor', '15249999.72', '79.59', '166666.67/500000.00/666666.67', '166666.47/8333.32/174999.79'],
  ['price', '21696909.48', '79.59', '28281.85/500000.00/528281.85', '503124.12/25156.21/528280.33'],
]

// 1.º vencimento a 01/01/2027, como na chamada à base de dados (o simulador faz o mesmo)
const inicio = (p: Periodicidade = 'mensal') => inicioDoPlano('2027-01-01', p)
const dia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const linha = (p: { capital: Decimal; juros: Decimal; total: Decimal }) =>
  `${p.capital.toFixed(2)}/${p.juros.toFixed(2)}/${p.total.toFixed(2)}`

describe('arredondamento: igual à base de dados, centavo a centavo', () => {
  it.each(completos)('%s %s a %s em %s prestações (%s)', (metodo, capital, taxa, n, per, juros, taeg, plano) => {
    const r = calcularAmortizacao(metodo, new Decimal(capital), new Decimal(taxa), n, inicio(per), per)
    expect(r.prestacoes.map((p) => `${dia(p.dataVencimento)}/${linha(p)}`).join(' ')).toBe(plano)
    expect(r.totalJuros.toFixed(2)).toBe(juros)
    expect(r.taeg.toFixed(2)).toBe(taeg)
  })

  it.each(grandes)('%s: 10 000 000,00 MT a 60 meses', (metodo, juros, taeg, primeira, ultima) => {
    const r = calcularAmortizacao(metodo, new Decimal(10_000_000), new Decimal('0.05'), 60, inicio(), 'mensal')
    expect(r.prestacoes).toHaveLength(60)
    expect(r.totalJuros.toFixed(2)).toBe(juros)
    expect(r.taeg.toFixed(2)).toBe(taeg)
    expect(linha(r.prestacoes[0])).toBe(primeira)
    expect(linha(r.prestacoes[59])).toBe(ultima)
  })
})

describe('regras que valem para todos os planos', () => {
  const todos = [
    ...completos.map(([m, c, t, n, p]) => [m, c, t, n, p] as const),
    ...grandes.map(([m]) => [m, 10_000_000, 0.05, 60, 'mensal' as Periodicidade] as const),
  ]

  it.each(todos)('%s %s a %s em %s prestações', (metodo, capital, taxa, n, per) => {
    const r = calcularAmortizacao(metodo, new Decimal(capital), new Decimal(taxa), n, inicio(per), per)
    const soma = (f: (p: (typeof r.prestacoes)[number]) => Decimal) =>
      r.prestacoes.reduce((s, p) => s.plus(f(p)), new Decimal(0))

    // o capital devolvido é exactamente o capital emprestado
    expect(soma((p) => p.capital).toFixed(2)).toBe(new Decimal(capital).toFixed(2))
    // os totais batem com a soma das prestações
    expect(soma((p) => p.juros).toFixed(2)).toBe(r.totalJuros.toFixed(2))
    expect(soma((p) => p.total).toFixed(2)).toBe(r.totalPagar.toFixed(2))
    for (const p of r.prestacoes) {
      // cada prestação é capital + juros, com cêntimos inteiros e nunca negativa
      expect(p.capital.plus(p.juros).toFixed(2)).toBe(p.total.toFixed(2))
      for (const v of [p.capital, p.juros, p.total]) {
        expect(v.isNegative()).toBe(false)
        expect(v.decimalPlaces()).toBeLessThanOrEqual(2)
      }
    }
  })
})
