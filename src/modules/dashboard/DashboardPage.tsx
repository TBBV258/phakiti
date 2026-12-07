import React from 'react'
import {
  TrendingUp,
  TrendingDown,
  Users,
  CreditCard,
  Banknote,
  AlertTriangle,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatMZN } from '@/lib/money'
import Decimal from 'decimal.js'

// Dados de exemplo (substituir por TanStack Query + Supabase)
const dadosDesembolsos = [
  { mes: 'Jan', valor: 1200000 },
  { mes: 'Fev', valor: 1800000 },
  { mes: 'Mar', valor: 2400000 },
  { mes: 'Abr', valor: 2100000 },
  { mes: 'Mai', valor: 3100000 },
  { mes: 'Jun', valor: 4120000 },
]

const dadosPAR = [
  { mes: 'Jan', par30: 3.2, par60: 1.8, par90: 0.9 },
  { mes: 'Fev', par30: 2.9, par60: 1.6, par90: 0.8 },
  { mes: 'Mar', par30: 3.5, par60: 2.1, par90: 1.2 },
  { mes: 'Abr', par30: 4.1, par60: 2.3, par90: 1.5 },
  { mes: 'Mai', par30: 3.8, par60: 2.0, par90: 1.1 },
  { mes: 'Jun', par30: 2.75, par60: 1.4, par90: 0.7 },
]

const emprestimosRecentes = [
  { id: 'PHK1284', cliente: 'Isaque Sitoe', valor: 150000, estado: 'Aprovado', data: '15/06/2024' },
  { id: 'PHK1283', cliente: 'Fátima Mondlane', valor: 75000, estado: 'Desembolsado', data: '14/06/2024' },
  { id: 'PHK1282', cliente: 'Lucas Maputo', valor: 220000, estado: 'Em Análise', data: '14/06/2024' },
  { id: 'PHK1281', cliente: 'Sofia Chongo', valor: 45000, estado: 'Rejeitado', data: '13/06/2024' },
  { id: 'PHK1280', cliente: 'Bernardo Langa', valor: 95000, estado: 'Activo', data: '12/06/2024' },
]

const estadoCor: Record<string, string> = {
  Aprovado: 'text-success',
  Desembolsado: 'text-info',
  'Em Análise': 'text-warning',
  Rejeitado: 'text-destructive',
  Activo: 'text-emerald-400',
}

interface KPICardProps {
  titulo: string
  valor: string
  variacao: number
  icone: React.ComponentType<{ size?: number; className?: string }>
  carregando?: boolean
}

function KPICard({ titulo, valor, variacao, icone: Icone, carregando = false }: KPICardProps) {
  if (carregando) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <Skeleton className="h-4 w-28" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-8 w-36 mb-2" />
          <Skeleton className="h-3 w-20" />
        </CardContent>
      </Card>
    )
  }

  const positivo = variacao >= 0

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{titulo}</CardTitle>
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <Icone size={16} className="text-primary" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold mb-1">{valor}</div>
        <div className={`flex items-center gap-1 text-xs ${positivo ? 'text-success' : 'text-destructive'}`}>
          {positivo ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
          <span>{positivo ? '+' : ''}{variacao.toFixed(1)}% vs. mês anterior</span>
        </div>
      </CardContent>
    </Card>
  )
}

export default function DashboardPage() {
  // TODO: Substituir por React Query + Supabase
  const carregando = false

  const kpis = [
    {
      titulo: 'Carteira Activa',
      valor: formatMZN(new Decimal(24800000)),
      variacao: 8.1,
      icone: Banknote,
    },
    {
      titulo: 'Empréstimos Activos',
      valor: '1\u00A0350',
      variacao: 3.2,
      icone: CreditCard,
    },
    {
      titulo: 'Desembolsos (mês)',
      valor: formatMZN(new Decimal(4120000)),
      variacao: 12.5,
      icone: TrendingUp,
    },
    {
      titulo: 'Clientes Activos',
      valor: '2\u00A0841',
      variacao: 5.7,
      icone: Users,
    },
    {
      titulo: 'PAR 30+',
      valor: '2,75%',
      variacao: -0.5,
      icone: AlertTriangle,
    },
    {
      titulo: 'Taxa de Recuperação',
      valor: '94,3%',
      variacao: 1.2,
      icone: TrendingUp,
    },
  ]

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Dados de exemplo — os indicadores reais chegam com os módulos de crédito (Fase 6).
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => (
          <KPICard key={kpi.titulo} {...kpi} carregando={carregando} />
        ))}
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Desembolsos */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Desembolsos Mensais</CardTitle>
            <CardDescription>Evolução dos desembolsos em MZN</CardDescription>
          </CardHeader>
          <CardContent>
            {carregando ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={dadosDesembolsos} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    className="fill-muted-foreground"
                    tickFormatter={(v: number) => `${(v / 1000000).toFixed(1)}M`}
                  />
                  <RechartsTooltip
                    formatter={(v) => [formatMZN(new Decimal(Number(v ?? 0))), 'Desembolsos']}
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="valor"
                    stroke="oklch(0.55 0.18 150)"
                    strokeWidth={2}
                    dot={{ r: 4, fill: 'oklch(0.55 0.18 150)' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* PAR */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Carteira em Risco (PAR)</CardTitle>
            <CardDescription>PAR 30, 60 e 90 dias (%)</CardDescription>
          </CardHeader>
          <CardContent>
            {carregando ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={dadosPAR} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${v}%`} />
                  <RechartsTooltip
                    formatter={(v) => [`${Number(v ?? 0).toFixed(2)}%`]}
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="par30" name="PAR 30" fill="oklch(0.769 0.188 70.08)" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="par60" name="PAR 60" fill="oklch(0.58 0.22 27)" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="par90" name="PAR 90" fill="oklch(0.45 0.2 20)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabela de empréstimos recentes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Empréstimos Recentes</CardTitle>
          <CardDescription>Últimos pedidos registados na plataforma</CardDescription>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">ID</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Cliente</th>
                    <th className="text-right py-2 px-3 text-xs font-medium text-muted-foreground">Valor</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Data</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {emprestimosRecentes.map((emp) => (
                    <tr key={emp.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-xs text-muted-foreground">{emp.id}</td>
                      <td className="py-2.5 px-3 font-medium">{emp.cliente}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{formatMZN(new Decimal(emp.valor))}</td>
                      <td className="py-2.5 px-3 text-muted-foreground">{emp.data}</td>
                      <td className="py-2.5 px-3">
                        <span className={`font-medium ${estadoCor[emp.estado] || ''}`}>{emp.estado}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
