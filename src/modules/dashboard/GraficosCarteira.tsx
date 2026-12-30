// Gráficos animados da carteira (ECharts). Carregado à parte com React.lazy.
import { useCallback } from 'react'
import Grafico, { type CoresTema } from '@/components/graficos/Grafico'
import { Decimal, formatMZN } from '@/lib/money'
import { percentagemPar, rotuloMes, valorCurto, type MesCarteira } from './evolucao'

const casas = (d: Decimal) => d.toFixed(1).replace('.', ',')

function base(c: CoresTema, meses: string[]) {
  return {
    grid: { left: 8, right: 12, top: 36, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: c.cartao,
      borderColor: c.borda,
      textStyle: { color: c.texto, fontSize: 12 },
      extraCssText: 'font-size:12px;line-height:1.5;box-shadow:0 4px 16px rgba(0,0,0,.12);',
      axisPointer: { type: 'shadow', shadowStyle: { color: `${c.borda}55` } },
    },
    legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: c.suave, fontSize: 12 } },
    xAxis: {
      type: 'category',
      data: meses.map(rotuloMes),
      axisLine: { lineStyle: { color: c.borda } },
      axisTick: { show: false },
      axisLabel: { color: c.suave, fontSize: 11 },
    },
  }
}

const eixoValor = (c: CoresTema) => ({
  type: 'value',
  axisLabel: { color: c.suave, fontSize: 11, formatter: (v: number) => valorCurto(v) },
  splitLine: { lineStyle: { color: c.borda, type: 'dashed' } },
})

/** Carteira em dívida (área, eixo da esquerda) e PAR 30+ em % (linha, eixo da direita). */
export function GraficoCarteiraPar({ dados, className }: { dados: MesCarteira[]; className?: string }) {
  const opcao = useCallback(
    (c: CoresTema) => ({
      ...base(c, dados.map((d) => d.mes)),
      tooltip: {
        ...base(c, []).tooltip,
        axisPointer: { type: 'line', lineStyle: { color: c.borda } },
        formatter: (ps: { dataIndex: number }[]) => {
          const d = dados[ps[0]?.dataIndex ?? 0]
          if (!d) return ''
          return [
            `<b>${rotuloMes(d.mes)}</b>`,
            `Carteira: ${formatMZN(d.carteira)}`,
            `PAR 30+: ${formatMZN(d.par30)} (${casas(percentagemPar(d))}%)`,
          ].join('<br/>')
        },
      },
      yAxis: [
        eixoValor(c),
        {
          type: 'value',
          min: 0,
          max: (v: { max: number }) => Math.max(10, Math.ceil(v.max / 5) * 5),
          axisLabel: { color: c.serie[2], fontSize: 11, formatter: (v: number) => `${v}%` },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Carteira em dívida',
          type: 'line',
          smooth: 0.3,
          smoothMonotone: 'x',
          symbolSize: 6,
          data: dados.map((d) => d.carteira.toNumber()),
          lineStyle: { width: 2.5, color: c.serie[0] },
          itemStyle: { color: c.serie[0] },
          areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${c.serie[0]}55` }, { offset: 1, color: `${c.serie[0]}05` }] } },
        },
        {
          name: 'PAR 30+ (%)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.3,
          smoothMonotone: 'x',
          symbolSize: 6,
          data: dados.map((d) => percentagemPar(d).toDecimalPlaces(2).toNumber()),
          lineStyle: { width: 2.5, color: c.serie[2] },
          itemStyle: { color: c.serie[2] },
        },
      ],
    }),
    [dados],
  )
  const ultimo = dados[dados.length - 1]
  const descricao = ultimo
    ? `Evolução da carteira nos últimos ${dados.length} meses. Em ${rotuloMes(ultimo.mes)}: carteira ${formatMZN(ultimo.carteira)}, PAR 30+ ${formatMZN(ultimo.par30)}.`
    : 'Sem dados da carteira.'
  return <Grafico opcao={opcao} descricao={descricao} className={className} />
}

/** Pagamentos recebidos em cada mês (barras). */
export function GraficoRecebidos({ dados, className }: { dados: MesCarteira[]; className?: string }) {
  const opcao = useCallback(
    (c: CoresTema) => ({
      ...base(c, dados.map((d) => d.mes)),
      legend: { show: false },
      grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
      tooltip: {
        ...base(c, []).tooltip,
        formatter: (ps: { dataIndex: number }[]) => {
          const d = dados[ps[0]?.dataIndex ?? 0]
          return d ? `<b>${rotuloMes(d.mes)}</b><br/>Recebido: ${formatMZN(d.recebido)}` : ''
        },
      },
      yAxis: eixoValor(c),
      series: [
        {
          name: 'Recebido',
          type: 'bar',
          barMaxWidth: 28,
          data: dados.map((d) => d.recebido.toNumber()),
          itemStyle: { color: c.serie[3], borderRadius: [4, 4, 0, 0] },
          emphasis: { itemStyle: { color: c.serie[0] } },
          animationDelay: (i: number) => i * 60,
        },
      ],
    }),
    [dados],
  )
  const total = dados.reduce((s, d) => s.plus(d.recebido), new Decimal(0))
  return (
    <Grafico
      opcao={opcao}
      descricao={`Pagamentos recebidos nos últimos ${dados.length} meses: ${formatMZN(total)} no total.`}
      className={className}
    />
  )
}

/** Desembolsos por mês (barras), para o painel. */
export function GraficoDesembolsosAnimado({ dados, className }: { dados: { mes: string; valor: Decimal; quantidade: number }[]; className?: string }) {
  const opcao = useCallback(
    (c: CoresTema) => ({
      ...base(c, dados.map((d) => d.mes)),
      legend: { show: false },
      grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
      tooltip: {
        ...base(c, []).tooltip,
        formatter: (ps: { dataIndex: number }[]) => {
          const d = dados[ps[0]?.dataIndex ?? 0]
          return d ? `<b>${rotuloMes(d.mes)}</b><br/>${formatMZN(d.valor)}<br/>${d.quantidade} empréstimo(s)` : ''
        },
      },
      yAxis: eixoValor(c),
      series: [
        {
          name: 'Desembolsado',
          type: 'bar',
          barMaxWidth: 28,
          data: dados.map((d) => d.valor.toNumber()),
          itemStyle: { color: c.serie[0], borderRadius: [4, 4, 0, 0] },
          animationDelay: (i: number) => i * 80,
        },
      ],
    }),
    [dados],
  )
  const total = dados.reduce((s, d) => s.plus(d.valor), new Decimal(0))
  return <Grafico opcao={opcao} descricao={`Desembolsos dos últimos meses: ${formatMZN(total)} no total.`} className={className ?? 'h-56 w-full'} />
}
