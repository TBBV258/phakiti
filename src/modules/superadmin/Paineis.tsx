// Painéis da Fase 8 do Super Admin: métricas globais, pagamentos de licença,
// pedidos de suporte, dispositivos e avisos de licença por instituição.
import { useState } from 'react'
import { ChevronDown, ChevronUp, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { abrirFicheiro } from '@/lib/documentos'
import { Decimal, formatMZN } from '@/lib/money'
import { NOMES_TIPO_DISPOSITIVO } from '@/lib/tipos'
import { cn } from '@/lib/utils'
import { CORES_ESTADO_PAGAMENTO_LICENCA, NOMES_ESTADO_PAGAMENTO_LICENCA, NOMES_METODO_LICENCA } from '@/modules/licenca/api'
import {
  CORES_ESTADO_TICKET,
  NOMES_CATEGORIA_TICKET,
  NOMES_ESTADO_TICKET,
  NOMES_PRIORIDADE,
  useDefinirEstadoTicket,
  useTickets,
  type EstadoTicket,
  type PrioridadeTicket,
  type Ticket,
} from '@/modules/suporte/api'
import { ConversaTicket } from '@/modules/suporte/Conversa'
import {
  useAvisosLicencaSA,
  useDecidirPagamentoLicenca,
  useDispositivosSA,
  useLibertarDispositivo,
  useMetricasSA,
  usePagamentosLicencaSA,
  type LicencaSA,
  type PagamentoLicencaSA,
} from './api'
import { formatarData as data, formatarNumero as numero } from '@/lib/formatos'

function Kpi({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="mt-1 font-display text-xl font-semibold tabular-nums">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>}
    </Card>
  )
}

// ---------------------------------------------------------------------------
export function MetricasGlobais() {
  const { data: m, isLoading, error } = useMetricasSA()
  if (isLoading) return <p className="text-sm text-muted-foreground">A carregar…</p>
  if (error || !m) return <p className="text-sm text-destructive">{error?.message ?? 'Sem dados.'}</p>

  const maximo = m.receita.por_mes.reduce((a, x) => Decimal.max(a, new Decimal(x.valor)), new Decimal(0))
  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi titulo="Instituições activas" valor={numero(m.instituicoes.activas)} detalhe={`${numero(m.instituicoes.total)} no total · ${numero(m.instituicoes.novas_30d)} novas em 30 dias`} />
        <Kpi titulo="Utilizadores activos" valor={numero(m.utilizadores.activos)} detalhe={`${numero(m.utilizadores.com_acesso_7d)} entraram nos últimos 7 dias`} />
        <Kpi titulo="Receita do mês" valor={formatMZN(m.receita.mes_actual)} detalhe={`${formatMZN(m.receita.ultimos_12m)} em 12 meses`} />
        <Kpi titulo="Pagamentos por verificar" valor={numero(m.receita.pendentes)} detalhe={formatMZN(m.receita.pendente_valor)} />
        <Kpi titulo="Licenças activas" valor={numero(m.licencas.activas)} detalhe={`${numero(m.licencas.activas_a_terminar_30d)} terminam em 30 dias`} />
        <Kpi titulo="Em teste gratuito" valor={numero(m.licencas.trial)} detalhe={`${numero(m.licencas.trial_a_terminar_7d)} terminam em 7 dias`} />
        <Kpi titulo="Expiradas / suspensas" valor={`${numero(m.licencas.expiradas)} / ${numero(m.licencas.suspensas)}`} />
        <Kpi titulo="Pedidos de suporte abertos" valor={numero(m.tickets.abertos)} detalhe={`${numero(m.tickets.urgentes)} alta/urgente · ${numero(m.tickets.aguarda_cliente)} aguardam cliente`} />
        <Kpi titulo="Dispositivos activos" valor={numero(m.dispositivos.activos)} detalhe={`${numero(m.dispositivos.pendentes)} pendentes`} />
        <Kpi titulo="Clientes nas instituições" valor={numero(m.carteira.clientes)} />
        <Kpi titulo="Empréstimos activos" valor={numero(m.carteira.emprestimos_activos)} detalhe={formatMZN(m.carteira.capital_desembolsado_activo)} />
      </section>

      <Card className="p-4">
        <p className="mb-3 font-semibold">Receita de licenças aprovadas (últimos 12 meses)</p>
        {m.receita.por_mes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ainda não há pagamentos aprovados.</p>
        ) : (
          <div className="space-y-1.5">
            {m.receita.por_mes.map((x) => (
              <div key={x.mes} className="grid grid-cols-[5rem_1fr_8rem] items-center gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">{x.mes}</span>
                <span className="h-3 rounded bg-muted">
                  <span
                    className="block h-3 rounded bg-primary"
                    style={{ width: `${maximo.isZero() ? 0 : new Decimal(x.valor).div(maximo).times(100).toFixed(1)}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{formatMZN(x.valor)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
function DecisaoPagamento({ p }: { p: PagamentoLicencaSA }) {
  const decidir = useDecidirPagamentoLicenca()
  const [rejeitar, setRejeitar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')

  async function aplicar(aprovar: boolean) {
    setErro('')
    try {
      await decidir.mutateAsync({ id: p.id, aprovar, motivo })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível guardar a decisão.')
    }
  }

  return (
    <div className="space-y-2">
      {rejeitar ? (
        <div className="flex flex-wrap gap-2">
          <Input className="min-w-56 flex-1" placeholder="Motivo da rejeição (ex.: comprovativo ilegível)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Button size="sm" variant="destructive" disabled={decidir.isPending} onClick={() => void aplicar(false)}>Rejeitar</Button>
          <Button size="sm" variant="outline" onClick={() => setRejeitar(false)}>Cancelar</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={decidir.isPending} onClick={() => void aplicar(true)}>
            Aprovar e activar {p.meses} {p.meses === 1 ? 'mês' : 'meses'}
          </Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRejeitar(true)}>Rejeitar</Button>
        </div>
      )}
      {erro && <p className="text-sm text-destructive">{erro}</p>}
    </div>
  )
}

export function PagamentosLicencaSA() {
  const { data: pagamentos = [], isLoading, error } = usePagamentosLicencaSA()
  const [filtro, setFiltro] = useState<'pendente' | ''>('pendente')
  const [erroFicheiro, setErroFicheiro] = useState('')
  const lista = pagamentos.filter((p) => !filtro || p.estado === filtro)

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button size="sm" variant={filtro === 'pendente' ? 'default' : 'outline'} onClick={() => setFiltro('pendente')}>
          Por verificar ({pagamentos.filter((p) => p.estado === 'pendente').length})
        </Button>
        <Button size="sm" variant={filtro === '' ? 'default' : 'outline'} onClick={() => setFiltro('')}>Todos</Button>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {erroFicheiro && <p className="text-sm text-destructive">{erroFicheiro}</p>}
      {!isLoading && lista.length === 0 && <Card className="p-8 text-center text-sm text-muted-foreground">Sem pagamentos {filtro ? 'por verificar' : ''}.</Card>}
      {lista.map((p) => (
        <Card key={p.id} className="space-y-3 p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{p.instituicao_nome}</p>
              <p>
                {formatMZN(p.valor)} · {p.meses} {p.meses === 1 ? 'mês' : 'meses'} · {NOMES_METODO_LICENCA[p.metodo]}
                {p.referencia ? ` · ref. ${p.referencia}` : ''} · pago em {data(p.data_pagamento)}
              </p>
              <p className="text-xs text-muted-foreground">
                {p.utilizadores.length} utilizador(es): {p.utilizadores.join(', ')} · enviado em {data(p.criado_em)}
              </p>
              {p.observacoes && <p className="text-xs text-muted-foreground">Obs.: {p.observacoes}</p>}
              {p.motivo_rejeicao && <p className="text-xs text-destructive">Motivo: {p.motivo_rejeicao}</p>}
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => abrirFicheiro(p.comprovativo_path).catch((e: Error) => setErroFicheiro(e.message))}>
                <FileText size={14} /> Ver comprovativo
              </Button>
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO_PAGAMENTO_LICENCA[p.estado])}>
                {NOMES_ESTADO_PAGAMENTO_LICENCA[p.estado]}
              </span>
            </div>
          </div>
          {p.estado === 'pendente' && <DecisaoPagamento p={p} />}
        </Card>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
function GerirTicket({ t }: { t: Ticket }) {
  const definir = useDefinirEstadoTicket()
  return (
    <div className="space-y-3 border-t border-border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Estado</span>
        <select
          className="h-8 rounded-md border border-input bg-background px-2 text-sm"
          value={t.estado}
          disabled={definir.isPending}
          onChange={(e) => definir.mutate({ ticketId: t.id, estado: e.target.value as EstadoTicket })}
        >
          {Object.entries(NOMES_ESTADO_TICKET).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="ml-2 text-muted-foreground">Prioridade</span>
        <select
          className="h-8 rounded-md border border-input bg-background px-2 text-sm"
          value={t.prioridade}
          disabled={definir.isPending}
          onChange={(e) => definir.mutate({ ticketId: t.id, estado: t.estado, prioridade: e.target.value as PrioridadeTicket })}
        >
          {Object.entries(NOMES_PRIORIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {definir.error && <span className="text-destructive">{definir.error.message}</span>}
      </div>
      <ConversaTicket ticket={t} ladoSuporte />
    </div>
  )
}

export function TicketsSA() {
  const { data: tickets = [], isLoading, error } = useTickets(true)
  const [soAbertos, setSoAbertos] = useState(true)
  const [aberto, setAberto] = useState<string | null>(null)
  const ordemPrioridade: Record<PrioridadeTicket, number> = { urgente: 0, alta: 1, normal: 2, baixa: 3 }
  const lista = tickets
    .filter((t) => !soAbertos || !['resolvido', 'fechado'].includes(t.estado))
    .sort((a, b) => ordemPrioridade[a.prioridade] - ordemPrioridade[b.prioridade])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button size="sm" variant={soAbertos ? 'default' : 'outline'} onClick={() => setSoAbertos(true)}>Em aberto</Button>
        <Button size="sm" variant={!soAbertos ? 'default' : 'outline'} onClick={() => setSoAbertos(false)}>Todos</Button>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {!isLoading && lista.length === 0 && <Card className="p-8 text-center text-sm text-muted-foreground">Sem pedidos de suporte.</Card>}
      {lista.map((t) => (
        <Card key={t.id} className="overflow-hidden p-0">
          <button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left" onClick={() => setAberto((a) => (a === t.id ? null : t.id))}>
            <div className="min-w-0">
              <p className="font-medium">#{t.numero} · {t.assunto}</p>
              <p className="text-xs text-muted-foreground">
                {t.instituicao?.nome ?? '—'} · {NOMES_CATEGORIA_TICKET[t.categoria]} · prioridade {NOMES_PRIORIDADE[t.prioridade].toLowerCase()} · actualizado em {data(t.actualizado_em)}
              </p>
            </div>
            <span className="flex items-center gap-2">
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO_TICKET[t.estado])}>{NOMES_ESTADO_TICKET[t.estado]}</span>
              {aberto === t.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          </button>
          {aberto === t.id && <GerirTicket t={t} />}
        </Card>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
export function DispositivosInstituicao({ instituicaoId }: { instituicaoId: string }) {
  const { data: dispositivos = [], isLoading, error } = useDispositivosSA(instituicaoId)
  const libertar = useLibertarDispositivo()
  const [aLibertar, setALibertar] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')

  async function confirmar(id: string) {
    setErro('')
    try {
      await libertar.mutateAsync({ id, motivo })
      setALibertar(null)
      setMotivo('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível libertar o dispositivo.')
    }
  }

  return (
    <div className="space-y-2 border-t border-border bg-muted/30 p-4">
      <p className="text-sm font-semibold">Dispositivos registados</p>
      <p className="text-xs text-muted-foreground">Libertar revoga o dispositivo e liberta a vaga; o utilizador terá de registar o novo aparelho.</p>
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {!isLoading && dispositivos.length === 0 && <p className="text-sm text-muted-foreground">Sem dispositivos.</p>}
      {dispositivos.map((d) => (
        <div key={d.id} className="space-y-2 rounded-md border border-border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">
                {d.perfil?.nome ?? 'Utilizador'} · {NOMES_TIPO_DISPOSITIVO[d.tipo]}{d.nome ? ` · ${d.nome}` : ''}
              </p>
              <p className="text-xs text-muted-foreground">
                {d.estado === 'activo' ? 'Activo' : d.estado === 'pendente' ? 'Pendente' : 'Revogado'} · registado em {data(d.registado_em)} · último acesso {data(d.ultimo_acesso)}
              </p>
            </div>
            {d.estado !== 'revogado' && aLibertar !== d.id && (
              <Button size="sm" variant="outline" onClick={() => { setALibertar(d.id); setMotivo('') }}>Libertar vaga</Button>
            )}
          </div>
          {aLibertar === d.id && (
            <div className="flex flex-wrap gap-2">
              <Input className="min-w-56 flex-1" placeholder="Motivo (ex.: pedido #12, telemóvel avariado)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              <Button size="sm" variant="destructive" disabled={libertar.isPending} onClick={() => void confirmar(d.id)}>Libertar</Button>
              <Button size="sm" variant="outline" onClick={() => setALibertar(null)}>Cancelar</Button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
const NOMES_CANAL_AVISO = { app: 'Na aplicação', email: 'Email', sms: 'SMS' } as const

export function AvisosLicenca({ instituicaoId, licencas }: { instituicaoId: string; licencas: LicencaSA[] }) {
  const { data: avisos = [], isLoading, error } = useAvisosLicencaSA(instituicaoId)
  const nomes = new Map(licencas.map((l) => [l.id, l.perfil?.nome ?? 'Utilizador']))
  return (
    <div className="space-y-1 pt-2">
      <p className="text-sm font-semibold">Avisos de fim de licença enviados</p>
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {!isLoading && avisos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum aviso enviado.</p>}
      {avisos.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {avisos.map((a) => (
            <li key={a.id}>
              {data(a.enviado_em)} · {nomes.get(a.licenca_id) ?? 'Utilizador'} · faltavam {a.dias_restantes} dia(s) · {NOMES_CANAL_AVISO[a.canal]}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
