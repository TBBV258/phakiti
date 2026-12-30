// Gráfico animado com Apache ECharts (só os módulos usados, para não pesar).
// Este ficheiro é carregado à parte (React.lazy) e só nas páginas com gráficos.
// As cores vêm das variáveis do tema, por isso seguem o modo claro/escuro.
import { useEffect, useRef, useState } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'

echarts.use([BarChart, LineChart, AriaComponent, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

export interface CoresTema {
  texto: string
  suave: string
  borda: string
  cartao: string
  serie: [string, string, string, string, string]
}

function lerCores(): CoresTema {
  const css = getComputedStyle(document.documentElement)
  const v = (nome: string, recurso: string) => css.getPropertyValue(nome).trim() || recurso
  return {
    texto: v('--foreground', '#181c1d'),
    suave: v('--muted-foreground', '#4a5657'),
    borda: v('--border', '#d0dbdb'),
    cartao: v('--card', '#ffffff'),
    serie: [
      v('--chart-1', '#006066'),
      v('--chart-2', '#f7b500'),
      v('--chart-3', '#ba1a1a'),
      v('--chart-4', '#007b82'),
      v('--chart-5', '#264044'),
    ],
  }
}

/** Cores actuais do tema; muda quando o utilizador troca claro/escuro. */
function useCoresTema(): CoresTema {
  const [cores, setCores] = useState(lerCores)
  useEffect(() => {
    const obs = new MutationObserver(() => setCores(lerCores()))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return cores
}

const semAnimacao = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export interface GraficoProps {
  /** Constrói a configuração com as cores do tema actual */
  opcao: (cores: CoresTema) => EChartsCoreOption
  /** Descrição em texto para leitores de ecrã */
  descricao: string
  className?: string
}

export default function Grafico({ opcao, descricao, className }: GraficoProps) {
  const ref = useRef<HTMLDivElement>(null)
  const instancia = useRef<echarts.ECharts | null>(null)
  const cores = useCoresTema()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const g = echarts.init(el, undefined, { renderer: 'canvas' })
    instancia.current = g
    const ro = new ResizeObserver(() => g.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      g.dispose()
      instancia.current = null
    }
  }, [])

  useEffect(() => {
    const animar = !semAnimacao()
    instancia.current?.setOption(
      {
        animation: animar,
        animationDuration: 900,
        animationEasing: 'cubicOut',
        animationDurationUpdate: 600,
        textStyle: { fontFamily: 'inherit', color: cores.suave },
        aria: { enabled: true },
        ...opcao(cores),
      },
      true,
    )
  }, [opcao, cores])

  return <div ref={ref} role="img" aria-label={descricao} className={className ?? 'h-64 w-full'} />
}
