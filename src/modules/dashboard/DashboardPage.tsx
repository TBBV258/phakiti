// Painel inicial da instituição. Só mostra dados reais: clientes e grupos, e a
// carteira de crédito calculada no servidor por public.resumo_carteira().
import React from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  BarChart3,
  FileCheck2,
  FileSpreadsheet,
  LineChart,
  Plus,
  UserPlus,
  Users,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Etiqueta } from '@/components/formulario'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { Decimal, formatMZN } from '@/lib/money'
import { cn } from '@/lib/utils'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import { CORES_BARRA_RISCO, DESCRICAO_CLASSE_RISCO, NOMES_CLASSE_RISCO, type ClasseRisco } from '@/modules/cobranca/tipos'
import { CORES_ESTADO_CLIENTE, NOMES_ESTADO_CLIENTE, type Cliente } from '@/modules/clientes/tipos'
import { formatarTelefone } from '@/modules/clientes/validacao'
import { formatarData as data, formatarNumero as numero } from '@/lib/formatos'
import { desdePrimeiroMovimento, percentagemPar, useEvolucaoCarteira } from './evolucao'

// Os gráficos (ECharts) vêm num ficheiro à parte, carregado só quando o painel abre.
const graficos = () => import('./GraficosCarteira')
const GraficoCarteiraPar = React.lazy(() => graficos().then((m) => ({ default: m.GraficoCarteiraPar })))
const GraficoRecebidos = React.lazy(() => graficos().then((m) => ({ default: m.GraficoRecebidos })))
const GraficoDesembolsosAnimado = React.lazy(() => graficos().then((m) => ({ default: m.GraficoDesembolsosAnimado })))

type ClienteRecente = Pick<Cliente, 'id' | 'nome' | 'bi_numero' | 'telefone' | 'estado' | 'criado_em'>

interface Resumo {
  clientesActivos: number
  gruposActivos: number
  novosNoMes: number
  documentosPorVerificar: number
  recentes: ClienteRecente[]
}

async function contar(q: PromiseLike<{ count: number | null; error: { message: string; code?: string } | null }>) {
  const { count, error } = await q
  if (error) throw erroBD(error)
  return count ?? 0
}

function useResumo(activo: boolean) {
  const { instituicao } = useAuth()
  return useQuery({
    queryKey: ['dashboard', 'resumo', instituicao?.id],
    enabled: activo && !!instituicao,
    staleTime: 60_000,
    queryFn: async (): Promise<Resumo> => {
      const inicioMes = new Date()
      inicioMes.setDate(1)
      inicioMes.setHours(0, 0, 0, 0)
      const so = { count: 'exact' as const, head: true }
      const [clientesActivos, gruposActivos, novosNoMes, documentosPorVerificar, recentes] = await Promise.all([
        contar(supabase.from('clientes').select('id', so).eq('estado', 'activo')),
        contar(supabase.from('grupos').select('id', so).eq('estado', 'activo')),
        contar(supabase.from('clientes').select('id', so).gte('criado_em', inicioMes.toISOString())),
        contar(supabase.from('cliente_documentos').select('id', so).is('verificado_em', null)),
        supabase
          .from('clientes')
          .select('id, nome, bi_numero, telefone, estado, criado_em')
          .order('criado_em', { ascending: false })
          .limit(5)
          .then(({ data, error }) => {
            if (error) throw erroBD(error)
            return data as ClienteRecente[]
          }),
      ])
      return { clientesActivos, gruposActivos, novosNoMes, documentosPorVerificar, recentes }
    },
  })
}

interface ResumoCarteira {
  emprestimosActivos: number
  carteiraActiva: Decimal
  par30: Decimal
  desembolsos: { mes: string; valor: Decimal; quantidade: number }[]
  /** Vazio até a migração da Fase 5 estar aplicada */
  porClasse: { classe: ClasseRisco; quantidade: number; capital: Decimal }[]
}

/** null = a função ainda não existe na base (migração por aplicar) */
function useCarteira(activo: boolean) {
  const { instituicao } = useAuth()
  return useQuery({
    queryKey: ['dashboard', 'carteira', instituicao?.id],
    enabled: activo && !!instituicao,
    staleTime: 60_000,
    queryFn: async (): Promise<ResumoCarteira | null> => {
      const { data, error } = await supabase.rpc('resumo_carteira')
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') return null
        throw erroBD(error)
      }
      const r = data as {
        emprestimos_activos: number
        carteira_activa: number | string
        par30: number | string
        desembolsos: { mes: string; valor: number | string; quantidade: number }[]
        por_classe?: { classe: ClasseRisco; quantidade: number; capital: number | string }[]
      }
      return {
        emprestimosActivos: r.emprestimos_activos,
        carteiraActiva: new Decimal(r.carteira_activa),
        par30: new Decimal(r.par30),
        desembolsos: r.desembolsos.map((d) => ({ mes: d.mes, valor: new Decimal(d.valor), quantidade: d.quantidade })),
        porClasse: (r.por_classe ?? []).map((c) => ({ classe: c.classe, quantidade: c.quantidade, capital: new Decimal(c.capital ?? 0) })),
      }
    },
  })
}


/** Desembolsos dos últimos meses (só meses com dados), em barras animadas. */
function GraficoDesembolsos({ dados }: { dados: ResumoCarteira['desembolsos'] }) {
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <header>
        <h2 className="text-base font-semibold">Desembolsos mensais</h2>
        <p className="text-xs text-muted-foreground">Valor desembolsado nos últimos 6 meses</p>
      </header>
      <React.Suspense fallback={<Skeleton className="h-56 w-full" />}>
        <GraficoDesembolsosAnimado dados={dados} />
      </React.Suspense>
    </article>
  )
}

/** Carteira, PAR 30+ e pagamentos recebidos nos últimos 12 meses. */
function EvolucaoCarteira({ dados, carregando }: { dados: import('./evolucao').MesCarteira[]; carregando: boolean }) {
  const meses = desdePrimeiroMovimento(dados)
  const ultimo = meses[meses.length - 1]
  const espera = <Skeleton className="h-64 w-full" />
  return (
    <section aria-labelledby="titulo-evolucao" className="grid gap-4 lg:grid-cols-5">
      <article className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 lg:col-span-3">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="titulo-evolucao" className="text-base font-semibold">Evolução da carteira</h2>
            <p className="text-xs text-muted-foreground">Capital em dívida e PAR 30+ no fim de cada mês</p>
          </div>
          {ultimo && (
            <p className="text-xs text-muted-foreground sm:text-right">
              PAR 30+ actual
              <span className="block text-base font-semibold text-foreground tabular-nums">
                {percentagemPar(ultimo).toFixed(1).replace('.', ',')}%
              </span>
            </p>
          )}
        </header>
        {carregando ? espera : (
          <React.Suspense fallback={espera}>
            <GraficoCarteiraPar dados={meses} />
          </React.Suspense>
        )}
      </article>
      <article className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 lg:col-span-2">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Pagamentos recebidos</h2>
            <p className="text-xs text-muted-foreground">Total confirmado em cada mês, já sem estornos</p>
          </div>
          <Link to="/app/relatorios" className="text-sm font-semibold text-primary hover:underline">Relatórios</Link>
        </header>
        {carregando ? espera : (
          <React.Suspense fallback={espera}>
            <GraficoRecebidos dados={meses} />
          </React.Suspense>
        )}
      </article>
    </section>
  )
}

const ORDEM_CLASSES: ClasseRisco[] = ['normal', 'atencao', 'risco', 'perda']

/** Capital em dívida por classe de risco (dias de atraso) */
function GraficoClasses({ dados }: { dados: ResumoCarteira['porClasse'] }) {
  const total = dados.reduce((t, d) => t.plus(d.capital), new Decimal(0))
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Carteira por classe de risco</h2>
          <p className="text-xs text-muted-foreground">Capital em dívida segundo os dias de atraso</p>
        </div>
        <Link to="/app/cobranca" className="text-sm font-semibold text-primary hover:underline">Cobrança</Link>
      </header>
      <ul className="space-y-2.5">
        {ORDEM_CLASSES.map((c) => {
          const d = dados.find((x) => x.classe === c)
          const largura = total.isZero() || !d ? 0 : d.capital.div(total).mul(100).toNumber()
          return (
            <li key={c} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
              <span className="text-muted-foreground" title={DESCRICAO_CLASSE_RISCO[c]}>{NOMES_CLASSE_RISCO[c]}</span>
              <span className="h-3 overflow-hidden rounded-full bg-muted">
                <span className={cn('barra-animada block h-full rounded-full', CORES_BARRA_RISCO[c])} style={{ width: `${d ? Math.max(largura, 2) : 0}%` }} />
              </span>
              <span className="font-mono text-xs tabular-nums">
                {total.isZero() || !d ? '0%' : `${largura.toFixed(1).replace('.', ',')}%`}{' '}
                <span className="text-muted-foreground">({d?.quantidade ?? 0})</span>
              </span>
            </li>
          )
        })}
      </ul>
    </article>
  )
}

function Indicador({
  titulo,
  valor,
  nota,
  icone: Icone,
  carregando,
  tom = 'primario',
  href,
}: {
  titulo: string
  valor: string
  nota: string
  icone: React.ComponentType<{ size?: number; className?: string }>
  carregando?: boolean
  tom?: 'primario' | 'aviso' | 'neutro'
  href?: string
}) {
  const conteudo = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{titulo}</span>
        <Icone
          size={20}
          className={cn(tom === 'aviso' ? 'text-warning' : tom === 'neutro' ? 'text-muted-foreground' : 'text-primary')}
        />
      </div>
      {carregando ? (
        <Skeleton className="h-8 w-24" />
      ) : (
        <p className={cn('font-display text-2xl font-semibold tabular-nums', tom === 'neutro' && 'text-muted-foreground')}>{valor}</p>
      )}
      <p className="text-xs text-muted-foreground">{nota}</p>
    </>
  )
  const classes = 'flex h-full flex-col justify-between gap-2 rounded-lg border border-border bg-card p-5'
  return href ? (
    <Link to={href} className={cn(classes, 'transition-colors hover:border-primary/50')}>
      {conteudo}
    </Link>
  ) : (
    <article className={classes}>{conteudo}</article>
  )
}

function GraficoPorChegar({
  titulo,
  descricao,
  icone: Icone,
  mensagem = 'Sem dados ainda. O gráfico aparece quando registar os primeiros empréstimos.',
}: {
  titulo: string
  descricao: string
  icone: typeof LineChart
  mensagem?: string
}) {
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <header>
        <h2 className="text-base font-semibold">{titulo}</h2>
        <p className="text-xs text-muted-foreground">{descricao}</p>
      </header>
      <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border text-center">
        <Icone size={26} className="text-muted-foreground/60" />
        <p className="max-w-xs text-sm text-muted-foreground">{mensagem}</p>
      </div>
    </article>
  )
}

export default function DashboardPage() {
  const { tem, perfil } = useAuth()
  const podeLer = tem('clientes.ler')
  const podeCriar = tem('clientes.criar')
  const { data: r, isLoading, error } = useResumo(podeLer)
  const podeVerCarteira = tem('emprestimos.ler')
  const { data: carteira, isLoading: aCarregarCarteira, error: erroCarteira } = useCarteira(podeVerCarteira)
  const semFuncao = carteira === null
  const percentPar =
    carteira && !carteira.carteiraActiva.isZero()
      ? carteira.par30.div(carteira.carteiraActiva).mul(100).toFixed(1).replace('.', ',')
      : null
  const primeiroNome = perfil?.nome?.split(' ')[0]
  const { data: evolucao, isLoading: aCarregarEvolucao } = useEvolucaoCarteira(12, podeVerCarteira)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            {primeiroNome ? `Olá, ${primeiroNome}` : 'Painel'}
          </h1>
          <p className="text-sm text-muted-foreground">Resumo da instituição com os dados registados no Phakiti.</p>
        </div>
        {podeCriar && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to="/app/clientes/importar">
                <FileSpreadsheet size={16} className="mr-2" />
                Importar Excel
              </Link>
            </Button>
            <Button asChild>
              <Link to="/app/clientes/novo">
                <Plus size={16} className="mr-2" />
                Novo cliente
              </Link>
            </Button>
          </div>
        )}
      </div>

      {error && <Alerta>{error.message}</Alerta>}
      {erroCarteira && <Alerta>{erroCarteira.message}</Alerta>}

      {/* Indicadores */}
      <section aria-label="Indicadores principais" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
        {podeLer && (
          <>
            <Indicador
              titulo="Clientes activos"
              valor={numero(r?.clientesActivos ?? 0)}
              nota="Clientes em estado activo"
              icone={Users}
              carregando={isLoading}
              href="/app/clientes"
            />
            <Indicador
              titulo="Novos este mês"
              valor={numero(r?.novosNoMes ?? 0)}
              nota="Clientes registados desde o dia 1"
              icone={UserPlus}
              carregando={isLoading}
            />
            <Indicador
              titulo="Grupos activos"
              valor={numero(r?.gruposActivos ?? 0)}
              nota="Grupos solidários com trâmites completos"
              icone={UsersRound}
              carregando={isLoading}
              href="/app/grupos"
            />
            <Indicador
              titulo="Documentos por verificar"
              valor={numero(r?.documentosPorVerificar ?? 0)}
              nota="Documentos de clientes ainda não verificados"
              icone={FileCheck2}
              carregando={isLoading}
              tom={r?.documentosPorVerificar ? 'aviso' : 'primario'}
            />
          </>
        )}
        {podeVerCarteira && (
          <>
            <Indicador
              titulo="Carteira activa"
              valor={carteira ? formatMZN(carteira.carteiraActiva) : '—'}
              nota={
                semFuncao
                  ? 'Falta aplicar a migração de numeração e carteira'
                  : `Capital em dívida de ${numero(carteira?.emprestimosActivos ?? 0)} empréstimo(s) activo(s)`
              }
              icone={Wallet}
              carregando={aCarregarCarteira}
              tom={carteira ? 'primario' : 'neutro'}
              href="/app/emprestimos"
            />
            <Indicador
              titulo="PAR 30+"
              valor={percentPar !== null ? `${percentPar}%` : '—'}
              nota={
                carteira && percentPar !== null
                  ? `${formatMZN(carteira.par30)} com atraso superior a 30 dias`
                  : 'Sem carteira activa'
              }
              icone={AlertTriangle}
              carregando={aCarregarCarteira}
              tom={carteira && carteira.par30.gt(0) ? 'aviso' : carteira ? 'primario' : 'neutro'}
            />
          </>
        )}
      </section>

      {/* Evolução mensal: só aparece depois do primeiro desembolso */}
      {podeVerCarteira && (aCarregarEvolucao || evolucao?.some((m) => !m.carteira.isZero() || !m.recebido.isZero())) && (
        <EvolucaoCarteira dados={evolucao ?? []} carregando={aCarregarEvolucao} />
      )}

      {/* Gráficos de crédito: vazios até haver empréstimos */}
      <section className="grid gap-4 lg:grid-cols-2">
        {carteira && carteira.desembolsos.length > 0 ? (
          <GraficoDesembolsos dados={carteira.desembolsos} />
        ) : (
          <GraficoPorChegar titulo="Desembolsos mensais" descricao="Evolução dos desembolsos em MZN" icone={LineChart} />
        )}
        {carteira && carteira.porClasse.length > 0 ? (
          <GraficoClasses dados={carteira.porClasse} />
        ) : (
          <GraficoPorChegar
            titulo="Carteira por classe de risco"
            descricao="Capital em dívida segundo os dias de atraso"
            icone={BarChart3}
            mensagem={carteira ? 'Aparece quando houver empréstimos activos e a migração da cobrança (Fase 5) estiver aplicada.' : undefined}
          />
        )}
      </section>

      {/* Clientes recentes */}
      {podeLer && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Clientes recentes</h2>
            <Link to="/app/clientes" className="text-sm font-semibold text-primary hover:underline">
              Ver todos
            </Link>
          </div>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            {isLoading ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !r?.recentes.length ? (
              <div className="flex flex-col items-center gap-3 p-10 text-center">
                <Users size={28} className="text-muted-foreground/60" />
                <div>
                  <p className="font-semibold">Ainda não há clientes</p>
                  <p className="text-sm text-muted-foreground">
                    Registe o primeiro cliente ou importe a sua lista a partir de um ficheiro Excel.
                  </p>
                </div>
                {podeCriar && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/app/clientes/importar">Importar Excel</Link>
                    </Button>
                    <Button size="sm" asChild>
                      <Link to="/app/clientes/novo">Novo cliente</Link>
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Telemóvel: cartões */}
                <ul className="divide-y divide-border md:hidden">
                  {r.recentes.map((c) => (
                    <li key={c.id}>
                      <Link to={`/app/clientes/${c.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-muted/60">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{c.nome}</span>
                          <span className="block font-mono text-xs text-muted-foreground">
                            {c.bi_numero} · {data(c.criado_em)}
                          </span>
                        </span>
                        <Etiqueta className={CORES_ESTADO_CLIENTE[c.estado]}>{NOMES_ESTADO_CLIENTE[c.estado]}</Etiqueta>
                      </Link>
                    </li>
                  ))}
                </ul>
                {/* Ecrã largo: tabela */}
                <table className="hidden w-full text-left text-sm md:table">
                  <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Nome</th>
                      <th className="px-4 py-3 font-medium">BI</th>
                      <th className="px-4 py-3 font-medium">Telefone</th>
                      <th className="px-4 py-3 font-medium">Registado</th>
                      <th className="px-4 py-3 font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {r.recentes.map((c) => (
                      <tr key={c.id} className="transition-colors hover:bg-muted/60">
                        <td className="px-4 py-3 font-medium">
                          <Link to={`/app/clientes/${c.id}`} className="hover:underline">
                            {c.nome}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{c.bi_numero}</td>
                        <td className="px-4 py-3 font-mono text-xs">{formatarTelefone(c.telefone)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{data(c.criado_em)}</td>
                        <td className="px-4 py-3">
                          <Etiqueta className={CORES_ESTADO_CLIENTE[c.estado]}>{NOMES_ESTADO_CLIENTE[c.estado]}</Etiqueta>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
