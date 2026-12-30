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
  taeg: Decimal  // Taxa Anual Efectiva Global, em % (TIR das prestações, anualizada)
}

function diasPorPeriodicidade(p: Periodicidade): number {
  switch (p) {
    case 'semanal': return 7
    case 'quinzenal': return 14
    case 'mensal': return 30
    case 'unico': return 0
  }
}

/**
 * Data de início do plano a partir do 1.º vencimento (AAAA-MM-DD): um período antes.
 * A base de dados (simular_emprestimo e o desembolso) recebe o 1.º vencimento; este cálculo
 * recebe o início, por isso os dois planos só coincidem com esta conversão.
 */
export function inicioDoPlano(primeiroVencimento: string, p: Periodicidade): Date {
  const d = new Date(`${primeiroVencimento}T00:00:00`)
  d.setDate(d.getDate() - diasPorPeriodicidade(p))
  return d
}

/** Períodos por ano de cada periodicidade ('unico' conta como um mês). */
const PERIODOS_POR_ANO: Record<Periodicidade, number> = { semanal: 52, quinzenal: 26, mensal: 12, unico: 12 }

/**
 * Taxa de juro de um período a partir da taxa mensal do produto:
 * taxa mensal × 12 ÷ períodos por ano (semanal ÷ 52, quinzenal ÷ 26).
 * Arredondada a 10 casas, igual à função SQL simular_emprestimo.
 * TODO(confirmar): conversão proporcional (e não composta) da taxa mensal para semanas/quinzenas.
 */
export function taxaPorPeriodo(taxaMensal: Decimal, periodicidade: Periodicidade): Decimal {
  return taxaMensal.mul(12).div(PERIODOS_POR_ANO[periodicidade]).toDecimalPlaces(10)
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
  // arredondado antes de repartir, como na função SQL
  const jurosTotal = arredondar(capital.mul(taxaPorPeriodo(taxaMensal, periodicidade)).mul(nrPrestacoes))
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
  const taeg = calcularTAEG(capital, prestacoes, periodicidade)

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
    const jur = arredondar(saldo.mul(taxaPorPeriodo(taxaMensal, periodicidade)))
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
  const taeg = calcularTAEG(capital, prestacoes, periodicidade)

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
  const i = taxaPorPeriodo(taxaMensal, periodicidade)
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
  const taeg = calcularTAEG(capital, prestacoes, periodicidade)

  return { prestacoes, totalCapital, totalJuros, totalPagar: totalCapital.plus(totalJuros), tan, taeg }
}

/**
 * TAEG: taxa anual efectiva global, em percentagem.
 * Procura a taxa por período i (TIR) que iguala o valor recebido pelo cliente ao valor actual
 * das prestações, Σ prestação_k ÷ (1 + i)^k, e anualiza-a de forma composta:
 * TAEG = (1 + i)^(períodos por ano) − 1.
 * `valorRecebido` é o capital menos os encargos pagos à cabeça (comissões, seguros), para que
 * entrem no custo. Igual à função SQL private.taeg_efectiva.
 * TODO(confirmar): fórmula e encargos a incluir exigidos pelo Banco de Moçambique.
 */
export function calcularTAEG(valorRecebido: Decimal, prestacoes: Pick<Prestacao, 'total'>[], periodicidade: Periodicidade): Decimal {
  if (prestacoes.length === 0 || valorRecebido.lte(0)) return new Decimal(0)
  const um = new Decimal(1)
  const valorActual = (i: Decimal) => {
    let soma = new Decimal(0)
    let desconto = um
    const factor = um.plus(i)
    for (const p of prestacoes) {
      desconto = desconto.div(factor)
      soma = soma.plus(p.total.mul(desconto))
    }
    return soma
  }
  // Sem juros (ou a pagar menos do que recebeu) a taxa efectiva é zero
  if (valorActual(new Decimal(0)).lte(valorRecebido)) return new Decimal(0)
  // O valor actual desce quando a taxa sobe: alarga o intervalo e depois divide-o ao meio
  let baixo = new Decimal(0)
  let alto = new Decimal(1)
  while (valorActual(alto).gt(valorRecebido) && alto.lt(1000)) alto = alto.mul(2)
  for (let n = 0; n < 200 && alto.minus(baixo).gt('1e-14'); n++) {
    const meio = baixo.plus(alto).div(2)
    if (valorActual(meio).gt(valorRecebido)) baixo = meio
    else alto = meio
  }
  const i = baixo.plus(alto).div(2)
  return arredondar(um.plus(i).pow(PERIODOS_POR_ANO[periodicidade]).minus(1).mul(100))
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
