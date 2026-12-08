// Painel inicial da instituição. Só mostra dados reais: os indicadores de crédito
// (carteira, desembolsos, PAR) aparecem quando o módulo de empréstimos estiver activo.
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
import { cn } from '@/lib/utils'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import { CORES_ESTADO_CLIENTE, NOMES_ESTADO_CLIENTE, type Cliente } from '@/modules/clientes/tipos'
import { formatarTelefone } from '@/modules/clientes/validacao'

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

const numero = (n: number) => n.toLocaleString('pt-MZ')
const data = (iso: string) => new Date(iso).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric' })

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

function GraficoPorChegar({ titulo, descricao, icone: Icone }: { titulo: string; descricao: string; icone: typeof LineChart }) {
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <header>
        <h2 className="text-base font-semibold">{titulo}</h2>
        <p className="text-xs text-muted-foreground">{descricao}</p>
      </header>
      <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border text-center">
        <Icone size={26} className="text-muted-foreground/60" />
        <p className="max-w-xs text-sm text-muted-foreground">
          Sem dados ainda. O gráfico aparece quando registar os primeiros empréstimos.
        </p>
      </div>
    </article>
  )
}

export default function DashboardPage() {
  const { tem, perfil } = useAuth()
  const podeLer = tem('clientes.ler')
  const podeCriar = tem('clientes.criar')
  const { data: r, isLoading, error } = useResumo(podeLer)
  const primeiroNome = perfil?.nome?.split(' ')[0]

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
        <Indicador titulo="Carteira activa" valor="—" nota="Disponível com o módulo de empréstimos" icone={Wallet} tom="neutro" />
        <Indicador titulo="PAR 30+" valor="—" nota="Disponível com o módulo de empréstimos" icone={AlertTriangle} tom="neutro" />
      </section>

      {/* Gráficos de crédito: vazios até haver empréstimos */}
      <section className="grid gap-4 lg:grid-cols-2">
        <GraficoPorChegar titulo="Desembolsos mensais" descricao="Evolução dos desembolsos em MZN" icone={LineChart} />
        <GraficoPorChegar titulo="Carteira em risco (PAR)" descricao="PAR 30, 60 e 90 dias (%)" icone={BarChart3} />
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
