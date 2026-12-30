// Relatórios (Fase 6): pré-visualização no ecrã e exportação em PDF e Excel.
import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileDown, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CabecalhoPagina, CampoSelect } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { useProcurarClientes } from '@/modules/reclamacoes/api'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { desdePrimeiroMovimento, useEvolucaoCarteira } from '@/modules/dashboard/evolucao'
import Auditoria from './Auditoria'
import {
  relatorioAtrasos,
  relatorioCarteira,
  relatorioDesembolsos,
  relatorioExtracto,
  relatorioGarantias,
  relatorioReclamacoes,
  relatorioRecebimentos,
  type Periodo,
} from './dados'
import { exportarExcel, exportarPdf, formatarValor, type Relatorio, type Seccao } from './modelo'

// Gráficos animados (ECharts), carregados só quando um relatório com gráfico abre
const graficos = () => import('@/modules/dashboard/GraficosCarteira')
const GraficoCarteiraPar = lazy(() => graficos().then((m) => ({ default: m.GraficoCarteiraPar })))
const GraficoRecebidos = lazy(() => graficos().then((m) => ({ default: m.GraficoRecebidos })))

/** Evolução dos últimos 12 meses, por cima dos relatórios de carteira e de recebimentos. */
function GraficoEvolucao({ tipo }: { tipo: 'carteira' | 'recebimentos' }) {
  const { data: todos, isLoading } = useEvolucaoCarteira(12)
  const data = todos ? desdePrimeiroMovimento(todos) : todos
  if (!isLoading && !data?.some((m) => !m.carteira.isZero() || !m.recebido.isZero())) return null
  const espera = <Skeleton className="h-64 w-full" />
  return (
    <Card className="p-4">
      <h3 className="font-semibold text-sm">
        {tipo === 'carteira' ? 'Carteira em dívida e PAR 30+, últimos 12 meses' : 'Pagamentos recebidos por mês, últimos 12 meses'}
      </h3>
      <p className="mb-2 text-xs text-muted-foreground">
        {tipo === 'carteira' ? 'Situação no fim de cada mês (o mês corrente até hoje).' : 'Pagamentos confirmados, já sem estornos.'}
      </p>
      {isLoading || !data ? espera : (
        <Suspense fallback={espera}>
          {tipo === 'carteira' ? <GraficoCarteiraPar dados={data} /> : <GraficoRecebidos dados={data} />}
        </Suspense>
      )}
    </Card>
  )
}

type Chave = 'carteira' | 'atrasos' | 'recebimentos' | 'desembolsos' | 'garantias' | 'extracto' | 'reclamacoes' | 'auditoria'

const RELATORIOS: { chave: Chave; nome: string; descricao: string; permissao: string }[] = [
  { chave: 'carteira', nome: 'Carteira', descricao: 'Por classe de risco e por produto, com PAR 30/60/90', permissao: 'relatorios.ler' },
  { chave: 'atrasos', nome: 'Mapa de atrasos', descricao: 'Empréstimos em atraso, dias, mora e contacto', permissao: 'relatorios.ler' },
  { chave: 'recebimentos', nome: 'Recebimentos', descricao: 'Pagamentos confirmados e estornos num período', permissao: 'relatorios.ler' },
  { chave: 'desembolsos', nome: 'Desembolsos', descricao: 'Empréstimos desembolsados num período', permissao: 'relatorios.ler' },
  { chave: 'garantias', nome: 'Garantias', descricao: 'Registadas, pendentes, libertadas e executadas', permissao: 'relatorios.ler' },
  { chave: 'extracto', nome: 'Extracto do cliente', descricao: 'Empréstimos, prestações e pagamentos de um cliente', permissao: 'relatorios.ler' },
  { chave: 'reclamacoes', nome: 'Reclamações (mensal)', descricao: 'Resumo e causas para o Banco de Moçambique', permissao: 'relatorios.reclamacoes' },
  { chave: 'auditoria', nome: 'Auditoria', descricao: 'Quem alterou o quê, quando e onde', permissao: 'auditoria.ler' },
]

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function mesActual(): Periodo {
  const h = new Date()
  return { desde: iso(new Date(h.getFullYear(), h.getMonth(), 1)), ate: iso(h) }
}

function TabelaSeccao({ s }: { s: Seccao }) {
  const direita = (i: number) => ['mzn', 'inteiro', 'percentagem'].includes(s.colunas[i]?.tipo ?? '')
  return (
    <Card className="p-4">
      <h3 className="mb-3 font-semibold">{s.titulo}</h3>
      {s.linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">{s.vazio ?? 'Sem registos.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>{s.colunas.map((c, i) => <th key={c.titulo} className={cn('py-2 pr-3 font-medium whitespace-nowrap', direita(i) && 'text-right')}>{c.titulo}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {s.linhas.slice(0, 300).map((l, n) => (
                <tr key={n} className={cn(s.negativas?.has(n) && 'text-destructive')}>
                  {l.map((v, i) => <td key={i} className={cn('py-1.5 pr-3', direita(i) && 'text-right tabular-nums whitespace-nowrap')}>{formatarValor(v, s.colunas[i]?.tipo)}</td>)}
                </tr>
              ))}
            </tbody>
            {s.totais && (
              <tfoot className="border-t font-semibold">
                <tr>{s.totais.map((v, i) => <td key={i} className={cn('py-2 pr-3', direita(i) && 'text-right tabular-nums whitespace-nowrap')}>{v === null ? '' : formatarValor(v, s.colunas[i]?.tipo)}</td>)}</tr>
              </tfoot>
            )}
          </table>
          {s.linhas.length > 300 && <p className="mt-2 text-xs text-muted-foreground">No ecrã mostram-se as primeiras 300 linhas; o PDF e o Excel têm todas ({s.linhas.length}).</p>}
        </div>
      )}
    </Card>
  )
}

function Vista({ chave }: { chave: Exclude<Chave, 'auditoria'> }) {
  const { instituicao } = useAuth()
  const [periodo, setPeriodo] = useState<Periodo>(mesActual)
  const [estadoGarantia, setEstadoGarantia] = useState('')
  const [hoje] = useState(() => new Date())
  const [mes, setMes] = useState(() => {
    const anterior = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
    return `${anterior.getFullYear()}-${String(anterior.getMonth() + 1).padStart(2, '0')}`
  })
  const [procura, setProcura] = useState('')
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(null)
  const { data: sugestoes = [] } = useProcurarClientes(cliente ? '' : procura)
  const [erroExp, setErroExp] = useState('')
  const [aExportar, setAExportar] = useState(false)

  const usaPeriodo = chave === 'recebimentos' || chave === 'desembolsos'
  const pronto = chave !== 'extracto' || !!cliente

  const { data: rel, isFetching, error, refetch } = useQuery({
    queryKey: ['relatorio', chave, periodo, estadoGarantia, mes, cliente?.id],
    enabled: pronto,
    queryFn: async (): Promise<Relatorio> => {
      switch (chave) {
        case 'carteira': return relatorioCarteira()
        case 'atrasos': return relatorioAtrasos()
        case 'recebimentos': return relatorioRecebimentos(periodo)
        case 'desembolsos': return relatorioDesembolsos(periodo)
        case 'garantias': return relatorioGarantias(estadoGarantia)
        case 'extracto': return relatorioExtracto(cliente!.id)
        case 'reclamacoes': {
          const [a, m] = mes.split('-').map(Number)
          return relatorioReclamacoes(a, m)
        }
      }
    },
  })

  async function exportar(tipo: 'pdf' | 'excel') {
    if (!rel) return
    setErroExp('')
    setAExportar(true)
    try {
      if (tipo === 'pdf') await exportarPdf(rel, instituicao)
      else await exportarExcel(rel)
    } catch (e) {
      setErroExp(e instanceof Error ? e.message : 'Não foi possível exportar.')
    } finally {
      setAExportar(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          {usaPeriodo && (
            <>
              <div><Label>Desde</Label><Input type="date" value={periodo.desde} onChange={(e) => setPeriodo((p) => ({ ...p, desde: e.target.value }))} /></div>
              <div><Label>Até</Label><Input type="date" value={periodo.ate} onChange={(e) => setPeriodo((p) => ({ ...p, ate: e.target.value }))} /></div>
            </>
          )}
          {chave === 'garantias' && (
            <CampoSelect
              id="rel-garantia"
              label="Estado"
              vazio="Todos"
              value={estadoGarantia}
              onChange={(e) => setEstadoGarantia(e.target.value)}
              opcoes={{ registada: 'Registada', pendente: 'Pendente', libertada: 'Libertada', executada: 'Executada' }}
            />
          )}
          {chave === 'reclamacoes' && (
            <div><Label>Mês</Label><Input type="month" value={mes} max={iso(hoje).slice(0, 7)} onChange={(e) => setMes(e.target.value)} /></div>
          )}
          {chave === 'extracto' && (
            <div className="relative w-full sm:w-80">
              <Label>Cliente</Label>
              <Input
                value={cliente ? cliente.nome : procura}
                onChange={(e) => {
                  setCliente(null)
                  setProcura(e.target.value)
                }}
                placeholder="Nome ou BI (mín. 3 letras)"
              />
              {!cliente && sugestoes.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full rounded-md border border-border bg-card shadow divide-y text-sm">
                  {sugestoes.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="w-full px-3 py-2 text-left hover:bg-muted" onClick={() => setCliente({ id: c.id, nome: c.nome })}>
                        {c.nome} <span className="text-muted-foreground">{c.bi_numero ?? ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={!pronto || isFetching} onClick={() => void refetch()}><RefreshCw size={14} className="mr-1" />Actualizar</Button>
            <Button size="sm" disabled={!rel || aExportar} onClick={() => void exportar('pdf')}><FileDown size={14} className="mr-1" />PDF</Button>
            <Button size="sm" variant="outline" disabled={!rel || aExportar} onClick={() => void exportar('excel')}><FileSpreadsheet size={14} className="mr-1" />Excel</Button>
          </div>
        </div>
        {erroExp && <p className="mt-2 text-sm text-destructive">{erroExp}</p>}
      </Card>

      {(chave === 'carteira' || chave === 'recebimentos') && <GraficoEvolucao tipo={chave} />}

      {!pronto && <p className="text-sm text-muted-foreground">Escolha o cliente para ver o extracto.</p>}
      {error && <Alerta>{error.message}</Alerta>}
      {isFetching && !rel && <p className="text-sm text-muted-foreground">A preparar o relatório…</p>}

      {rel && (
        <>
          <div>
            <h2 className="text-lg font-semibold">{rel.titulo}</h2>
            {rel.subtitulo && <p className="text-sm text-muted-foreground">{rel.subtitulo}</p>}
          </div>
          {rel.resumo && rel.resumo.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {rel.resumo.map(([k, v]) => (
                <Card key={k} className="p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="mt-1 font-semibold">{v}</p></Card>
              ))}
            </div>
          )}
          {rel.seccoes.map((s) => <TabelaSeccao key={s.titulo} s={s} />)}
          {rel.nota && <p className="text-xs text-muted-foreground">{rel.nota}</p>}
        </>
      )}
    </div>
  )
}

export default function RelatoriosPage() {
  const { tem } = useAuth()
  const disponiveis = RELATORIOS.filter((r) => tem(r.permissao))
  const [chave, setChave] = useState<Chave | null>(disponiveis[0]?.chave ?? null)

  return (
    <div className="space-y-5 max-w-6xl">
      <CabecalhoPagina titulo="Relatórios" descricao="Escolha o relatório, veja-o no ecrã e exporte em PDF ou Excel." />
      {disponiveis.length === 0 && <Alerta>O seu perfil não tem acesso a relatórios.</Alerta>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {disponiveis.map((r) => (
          <button
            key={r.chave}
            type="button"
            onClick={() => setChave(r.chave)}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors hover:bg-muted/60',
              chave === r.chave ? 'border-primary bg-primary-soft/40' : 'border-border bg-card',
            )}
          >
            <p className="font-semibold text-sm">{r.nome}</p>
            <p className="text-xs text-muted-foreground">{r.descricao}</p>
          </button>
        ))}
      </div>
      {chave === 'auditoria' ? <Auditoria /> : chave ? <Vista key={chave} chave={chave} /> : null}
    </div>
  )
}
