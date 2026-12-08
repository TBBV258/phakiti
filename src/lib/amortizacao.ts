/**
 * Cálculos de amortização: Flat, Saldo Devedor e Price
 * Utiliza decimal.js — nunca number nativo para cálculos financeiros.
 */
import Decimal from 'decimal.js'
import { arredondar } from './money'

export type MetodoJuro = 'flat' | 'saldo_devedor' | 'price'
export type Periodicidade = 'semanal' | 'quinzenal' | 'mensal' | 'unico'

export interface Prestacao {
  numero: number
  dataVencimento: Date
  capital: Decimal
  juros: Decimal
  total: Decimal
}

export interface PlanoAmortizacao {
  prestacoes: Prestacao[]
  totalCapital: Decimal
  totalJuros: Decimal
  totalPagar: Decimal
  tan: Decimal   // Taxa Anual Nominal
  taeg: Decimal  // Taxa Anual Efectiva Global (aproximada)
}

function diasPorPeriodicidade(p: Periodicidade): number {
  switch (p) {
    case 'semanal': return 7
    case 'quinzenal': return 14
    case 'mensal': return 30
    case 'unico': return 0
  }
}

function adicionarDias(data: Date, dias: number): Date {
  const d = new Date(data)
  d.setDate(d.getDate() + dias)
  return d
}

/**
 * Amortização Flat (juro sobre capital inicial)
 */
export function calcularFlat(
  capital: Decimal,
  taxaMensal: Decimal,
  nrPrestacoes: number,
  dataInicio: Date,
  periodicidade: Periodicidade
): PlanoAmortizacao {
  const jurosTotal = capital.mul(taxaMensal).mul(nrPrestacoes)
  const capitalPrestacao = arredondar(capital.div(nrPrestacoes))
  const jurosPrestacao = arredondar(jurosTotal.div(nrPrestacoes))
  const diasPeriodo = diasPorPeriodicidade(periodicidade)

  const prestacoes: Prestacao[] = []
  let capitalAcum = new Decimal(0)
  let jurosAcum = new Decimal(0)

  for (let i = 1; i <= nrPrestacoes; i++) {
    const dataVenc = adicionarDias(dataInicio, diasPeriodo * i)
    // Ajuste de arredondamento na última prestação
    const isUltima = i === nrPrestacoes
    const cap = isUltima ? capital.minus(capitalAcum) : capitalPrestacao
    const jur = isUltima ? jurosTotal.minus(jurosAcum) : jurosPrestacao

    capitalAcum = capitalAcum.plus(cap)
    jurosAcum = jurosAcum.plus(jur)

    prestacoes.push({
      numero: i,
      dataVencimento: dataVenc,
      capital: arredondar(cap),
      juros: arredondar(jur),
      total: arredondar(cap.plus(jur)),
    })
  }

  const totalCapital = prestacoes.reduce((a, p) => a.plus(p.capital), new Decimal(0))
  const totalJuros = prestacoes.reduce((a, p) => a.plus(p.juros), new Decimal(0))
  const tan = taxaMensal.mul(12)
  const taeg = calcularTAEG(capital, prestacoes)

  return { prestacoes, totalCapital, totalJuros, totalPagar: totalCapital.plus(totalJuros), tan, taeg }
}

/**
 * Amortização Saldo Devedor (juro decresce com o capital)
 */
export function calcularSaldoDevedor(
  capital: Decimal,
  taxaMensal: Decimal,
  nrPrestacoes: number,
  dataInicio: Date,
  periodicidade: Periodicidade
): PlanoAmortizacao {
  const capitalPrestacao = arredondar(capital.div(nrPrestacoes))
  const diasPeriodo = diasPorPeriodicidade(periodicidade)
  const prestacoes: Prestacao[] = []
  let saldo = capital

  for (let i = 1; i <= nrPrestacoes; i++) {
    const dataVenc = adicionarDias(dataInicio, diasPeriodo * i)
    const isUltima = i === nrPrestacoes
    const jur = arredondar(saldo.mul(taxaMensal))
    const cap = isUltima ? saldo : capitalPrestacao

    prestacoes.push({
      numero: i,
      dataVencimento: dataVenc,
      capital: cap,
      juros: jur,
      total: arredondar(cap.plus(jur)),
    })
    saldo = saldo.minus(cap)
  }

  const totalCapital = prestacoes.reduce((a, p) => a.plus(p.capital), new Decimal(0))
  const totalJuros = prestacoes.reduce((a, p) => a.plus(p.juros), new Decimal(0))
  const tan = taxaMensal.mul(12)
  const taeg = calcularTAEG(capital, prestacoes)

  return { prestacoes, totalCapital, totalJuros, totalPagar: totalCapital.plus(totalJuros), tan, taeg }
}

/**
 * Amortização Price (prestação constante)
 */
export function calcularPrice(
  capital: Decimal,
  taxaMensal: Decimal,
  nrPrestacoes: number,
  dataInicio: Date,
  periodicidade: Periodicidade
): PlanoAmortizacao {
  const diasPeriodo = diasPorPeriodicidade(periodicidade)
  if (taxaMensal.isZero()) {
    return calcularFlat(capital, taxaMensal, nrPrestacoes, dataInicio, periodicidade)
  }
  // Fórmula Price: R = PV * i / (1 - (1+i)^-n)
  const i = taxaMensal
  const potencia = i.plus(1).pow(-nrPrestacoes)
  const prestacaoValor = arredondar(
    capital.mul(i).div(new Decimal(1).minus(potencia))
  )

  const prestacoes: Prestacao[] = []
  let saldo = capital

  for (let k = 1; k <= nrPrestacoes; k++) {
    const dataVenc = adicionarDias(dataInicio, diasPeriodo * k)
    const jur = arredondar(saldo.mul(i))
    const isUltima = k === nrPrestacoes
    const cap = isUltima ? saldo : arredondar(prestacaoValor.minus(jur))
    const total = isUltima ? arredondar(cap.plus(jur)) : prestacaoValor

    prestacoes.push({
      numero: k,
      dataVencimento: dataVenc,
      capital: cap,
      juros: jur,
      total,
    })
    saldo = saldo.minus(cap)
  }

  const totalCapital = prestacoes.reduce((a, p) => a.plus(p.capital), new Decimal(0))
  const totalJuros = prestacoes.reduce((a, p) => a.plus(p.juros), new Decimal(0))
  const tan = taxaMensal.mul(12)
  const taeg = calcularTAEG(capital, prestacoes)

  return { prestacoes, totalCapital, totalJuros, totalPagar: totalCapital.plus(totalJuros), tan, taeg }
}

/**
 * Calcula a TAEG usando o método Newton-Raphson (aproximação)
 */
function calcularTAEG(capital: Decimal, prestacoes: Prestacao[]): Decimal {
  // Simplificação: TIR mensal × 12 × 100 para uma primeira aproximação
  // Uma implementação exacta requer iteração numérica completa
  if (prestacoes.length === 0) return new Decimal(0)
  const totalPagar = prestacoes.reduce((a, p) => a.plus(p.total), new Decimal(0))
  const juroTotal = totalPagar.minus(capital)
  const duracaoMeses = prestacoes.length
  const taegAprox = juroTotal.div(capital).div(duracaoMeses).mul(12).mul(100)
  return arredondar(taegAprox)
}

export function calcularAmortizacao(
  metodo: MetodoJuro,
  capital: Decimal,
  taxaMensal: Decimal,
  nrPrestacoes: number,
  dataInicio: Date,
  periodicidade: Periodicidade
): PlanoAmortizacao {
  switch (metodo) {
    case 'flat': return calcularFlat(capital, taxaMensal, nrPrestacoes, dataInicio, periodicidade)
    case 'saldo_devedor': return calcularSaldoDevedor(capital, taxaMensal, nrPrestacoes, dataInicio, periodicidade)
    case 'price': return calcularPrice(capital, taxaMensal, nrPrestacoes, dataInicio, periodicidade)
  }
}
