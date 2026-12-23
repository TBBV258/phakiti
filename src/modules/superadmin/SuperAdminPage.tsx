// Painel Super Admin: lista das instituições (empresas) clientes do Phakiti, com
// totais de utilização, estado e licenças. Os dados vêm de funções no servidor
// que só respondem ao papel super_admin.
import { useMemo, useState } from 'react'
import { BarChart3, Building2, ChevronDown, ChevronUp, LifeBuoy, LogOut, Receipt, RefreshCw, Search, ShieldCheck, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SimboloPhakiti } from '@/components/marca'
import { AlternarTema } from '@/components/tema'
import { useAuth } from '@/modules/auth/contexto'
import { Decimal, formatMZN } from '@/lib/money'
import { NOMES_PAPEL } from '@/lib/tipos'
import { cn } from '@/lib/utils'
import {
  useActualizarLicenca,
  useDefinirEstadoInstituicao,
  useInstituicoesSA,
  useLicencasSA,
  type EstadoInstituicao,
  type EstadoLicenca,
  type InstituicaoSA,
  type LicencaSA,
} from './api'
import { AvisosLicenca, DispositivosInstituicao, MetricasGlobais, PagamentosLicencaSA, TicketsSA } from './Paineis'
import { formatarData as data, formatarNumero as numero } from '@/lib/formatos'

const NOMES_ESTADO: Record<EstadoInstituicao, string> = { activa: 'Activa', suspensa: 'Suspensa', encerrada: 'Encerrada' }
const CORES_ESTADO: Record<EstadoInstituicao, string> = {
  activa: 'bg-primary-soft text-primary-soft-foreground',
  suspensa: 'bg-dourado/20 text-foreground',
  encerrada: 'bg-destructive/15 text-destructive',
}
const NOMES_LICENCA: Record<EstadoLicenca, string> = { trial: 'Teste gratuito', activa: 'Activa', expirada: 'Expirada', suspensa: 'Suspensa' }

/** Soma dias a partir da data maior entre hoje e a data indicada (prolongar sem perder dias). */
function prolongar(desde: string | null, dias: number): string {
  const base = new Date(Math.max(Date.now(), desde ? new Date(desde).getTime() : 0))
  base.setDate(base.getDate() + dias)
  return base.toISOString()
}

function Licencas({ instituicao }: { instituicao: InstituicaoSA }) {
  const { data: licencas = [], isLoading, error } = useLicencasSA(instituicao.id)
  const actualizar = useActualizarLicenca(instituicao.id)
  const [erro, setErro] = useState('')

  async function aplicar(l: LicencaSA, estado: EstadoLicenca, extra: { fim?: string; trialFim?: string } = {}) {
    setErro('')
    try {
      await actualizar.mutateAsync({ id: l.id, estado, ...extra })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível actualizar a licença.')
    }
  }

  return (
    <div className="space-y-2 border-t border-border bg-muted/30 p-4">
      <p className="text-sm font-semibold">Licenças dos utilizadores</p>
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {!isLoading && licencas.length === 0 && <p className="text-sm text-muted-foreground">Sem licenças registadas.</p>}
      {licencas.map((l) => (
        <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card p-3">
          <div className="min-w-0">
            <p className="font-medium">
              {l.perfil?.nome ?? 'Utilizador'}{' '}
              <span className="text-xs text-muted-foreground">· {l.perfil ? NOMES_PAPEL[l.perfil.papel] : ''}{l.perfil && !l.perfil.activo ? ' · conta desactivada' : ''}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {NOMES_LICENCA[l.estado]} ·{' '}
              {l.estado === 'trial' ? `teste até ${data(l.trial_fim)}` : l.fim ? `válida até ${data(l.fim)}` : 'sem data de fim'} ·
              dispositivos: {l.limite_pc} PC, {l.limite_telemovel} telemóvel, {l.limite_tablet} tablet
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {l.estado === 'trial' && (
              <Button size="sm" variant="outline" disabled={actualizar.isPending} onClick={() => void aplicar(l, 'trial', { trialFim: prolongar(l.trial_fim, 15) })}>
                +15 dias de teste
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={actualizar.isPending} onClick={() => void aplicar(l, 'activa', { fim: prolongar(l.estado === 'activa' ? l.fim : null, 30) })}>
              {l.estado === 'activa' ? '+1 mês' : 'Activar 1 mês'}
            </Button>
            <Button size="sm" variant="outline" disabled={actualizar.isPending} onClick={() => void aplicar(l, 'activa', { fim: prolongar(l.estado === 'activa' ? l.fim : null, 365) })}>
              {l.estado === 'activa' ? '+1 ano' : 'Activar 1 ano'}
            </Button>
            {l.estado !== 'suspensa' ? (
              <Button size="sm" variant="ghost" className="text-destructive" disabled={actualizar.isPending} onClick={() => void aplicar(l, 'suspensa')}>
                Suspender
              </Button>
            ) : (
              <Button size="sm" variant="ghost" disabled={actualizar.isPending} onClick={() => void aplicar(l, l.fim ? 'activa' : 'trial')}>
                Reactivar
              </Button>
            )}
          </div>
        </div>
      ))}
      <AvisosLicenca instituicaoId={instituicao.id} licencas={licencas} />
    </div>
  )
}

function AlterarEstado({
  instituicao,
  estado,
  aoFechar,
}: {
  instituicao: InstituicaoSA
  estado: EstadoInstituicao
  aoFechar: () => void
}) {
  const definir = useDefinirEstadoInstituicao()
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const accao = estado === 'activa' ? 'Reactivar' : estado === 'suspensa' ? 'Suspender' : 'Encerrar'

  async function confirmar() {
    setErro('')
    try {
      await definir.mutateAsync({ id: instituicao.id, estado, motivo })
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível alterar o estado.')
    }
  }

  return (
    <div className="space-y-3 border-t border-border bg-muted/30 p-4">
      <p className="text-sm">
        <span className="font-semibold">{accao} {instituicao.nome}.</span>{' '}
        {estado === 'activa'
          ? 'Os utilizadores voltam a ter acesso.'
          : 'Todos os utilizadores desta instituição ficam sem acesso até ser reactivada.'}
      </p>
      <div>
        <Label>Motivo {estado === 'activa' ? '(opcional)' : '(obrigatório)'}</Label>
        <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: pagamento da subscrição em atraso" />
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant={estado === 'activa' ? 'default' : 'destructive'} disabled={definir.isPending} onClick={() => void confirmar()}>
          {definir.isPending ? 'A guardar…' : accao}
        </Button>
        <Button size="sm" variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </div>
  )
}

type Painel = 'licencas' | 'dispositivos' | EstadoInstituicao

function ListaInstituicoes() {
  const { data: instituicoes = [], isLoading, error, refetch, isFetching } = useInstituicoesSA()
  const [pesquisa, setPesquisa] = useState('')
  const [filtro, setFiltro] = useState<EstadoInstituicao | ''>('')
  const [aberta, setAberta] = useState<{ id: string; painel: Painel } | null>(null)

  const totais = useMemo(
    () =>
      instituicoes.reduce(
        (t, i) => ({
          activas: t.activas + (i.estado === 'activa' ? 1 : 0),
          suspensas: t.suspensas + (i.estado !== 'activa' ? 1 : 0),
          utilizadores: t.utilizadores + Number(i.utilizadores),
          emprestimos: t.emprestimos + Number(i.emprestimos_activos),
          capital: t.capital.plus(i.capital_activo),
        }),
        { activas: 0, suspensas: 0, utilizadores: 0, emprestimos: 0, capital: new Decimal(0) },
      ),
    [instituicoes],
  )

  const lista = instituicoes.filter((i) => {
    const t = pesquisa.trim().toLowerCase()
    return (!filtro || i.estado === filtro) && (!t || i.nome.toLowerCase().includes(t) || (i.nuit ?? '').includes(t))
  })

  const alternar = (id: string, painel: Painel) =>
    setAberta((a) => (a?.id === id && a.painel === painel ? null : { id, painel }))

  return (
    <div className="space-y-6">
        <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            ['Instituições', numero(instituicoes.length)],
            ['Activas', numero(totais.activas)],
            ['Suspensas / encerradas', numero(totais.suspensas)],
            ['Utilizadores', numero(totais.utilizadores)],
            ['Empréstimos activos', `${numero(totais.emprestimos)} · ${formatMZN(totais.capital)}`],
          ].map(([titulo, valor]) => (
            <Card key={titulo} className="p-4">
              <p className="text-xs text-muted-foreground">{titulo}</p>
              <p className="mt-1 font-display text-xl font-semibold tabular-nums">{isLoading ? '…' : valor}</p>
            </Card>
          ))}
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Pesquisar por nome ou NUIT" value={pesquisa} onChange={(e) => setPesquisa(e.target.value)} />
          </div>
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as EstadoInstituicao | '')}
          >
            <option value="">Todos os estados</option>
            <option value="activa">Activas</option>
            <option value="suspensa">Suspensas</option>
            <option value="encerrada">Encerradas</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw size={15} className={cn(isFetching && 'animate-spin')} /> Actualizar
          </Button>
        </div>

        {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}

        <div className="space-y-3">
          {lista.map((i) => (
            <Card key={i.id} className="overflow-hidden p-0">
              <div className="flex flex-wrap items-start justify-between gap-4 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                    <Building2 size={19} />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {i.nome}
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO[i.estado])}>{NOMES_ESTADO[i.estado]}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      NUIT {i.nuit ?? '—'}{i.nr_registo_bm ? ` · Registo BM ${i.nr_registo_bm}` : ''} · registada em {data(i.criado_em)}
                    </p>
                    <p className="text-xs text-muted-foreground">{[i.contacto, i.morada].filter(Boolean).join(' · ') || 'Sem contacto'}</p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-muted-foreground">Utilizadores</dt><dd className="font-semibold tabular-nums">{numero(i.utilizadores_activos)}/{numero(i.utilizadores)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Clientes</dt><dd className="font-semibold tabular-nums">{numero(i.clientes)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Empréstimos activos</dt><dd className="font-semibold tabular-nums">{numero(i.emprestimos_activos)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Capital activo</dt><dd className="font-semibold tabular-nums">{formatMZN(i.capital_activo)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Licenças</dt><dd className="tabular-nums">{i.licencas_activas} activa(s) · {i.licencas_trial} em teste</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Próximo fim</dt><dd>{data(i.proximo_fim_licenca)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Último acesso</dt><dd>{data(i.ultimo_acesso)}</dd></div>
                </dl>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
                <Button size="sm" variant="outline" onClick={() => alternar(i.id, 'licencas')}>
                  <ShieldCheck size={15} /> Licenças {aberta?.id === i.id && aberta.painel === 'licencas' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </Button>
                <Button size="sm" variant="outline" onClick={() => alternar(i.id, 'dispositivos')}>
                  <Smartphone size={15} /> Dispositivos {aberta?.id === i.id && aberta.painel === 'dispositivos' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </Button>
                {i.estado === 'activa' ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => alternar(i.id, 'suspensa')}>Suspender</Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => alternar(i.id, 'encerrada')}>Encerrar</Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => alternar(i.id, 'activa')}>Reactivar</Button>
                )}
              </div>
              {aberta?.id === i.id && aberta.painel === 'licencas' && <Licencas instituicao={i} />}
              {aberta?.id === i.id && aberta.painel === 'dispositivos' && <DispositivosInstituicao instituicaoId={i.id} />}
              {aberta?.id === i.id && aberta.painel !== 'licencas' && aberta.painel !== 'dispositivos' && (
                <AlterarEstado instituicao={i} estado={aberta.painel} aoFechar={() => setAberta(null)} />
              )}
            </Card>
          ))}
          {!isLoading && lista.length === 0 && (
            <Card className="p-10 text-center text-sm text-muted-foreground">
              {instituicoes.length === 0 ? 'Ainda não há instituições registadas.' : 'Nenhuma instituição corresponde à pesquisa.'}
            </Card>
          )}
        </div>
    </div>
  )
}

const SEPARADORES = [
  { id: 'metricas', nome: 'Métricas', icone: BarChart3 },
  { id: 'instituicoes', nome: 'Instituições', icone: Building2 },
  { id: 'pagamentos', nome: 'Pagamentos de licença', icone: Receipt },
  { id: 'tickets', nome: 'Suporte', icone: LifeBuoy },
] as const

export default function SuperAdminPage() {
  const { perfil, sair } = useAuth()
  const [separador, setSeparador] = useState<(typeof SEPARADORES)[number]['id']>('metricas')

  return (
    <div className="min-h-dvh bg-background">
      <header className="flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-8">
        <div className="flex items-center gap-3">
          <SimboloPhakiti fundo />
          <div>
            <p className="font-display text-lg font-semibold leading-tight">Phakiti · Super Admin</p>
            <p className="text-xs text-muted-foreground">Instituições, licenças, pagamentos e suporte</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-sm text-muted-foreground sm:inline">{perfil?.nome}</span>
          <AlternarTema />
          <Button variant="outline" size="sm" onClick={() => void sair()}>
            <LogOut size={15} /> Sair
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
        <nav className="flex flex-wrap gap-2 border-b border-border pb-3">
          {SEPARADORES.map((t) => (
            <Button key={t.id} size="sm" variant={separador === t.id ? 'default' : 'ghost'} onClick={() => setSeparador(t.id)}>
              <t.icone size={15} /> {t.nome}
            </Button>
          ))}
        </nav>
        {separador === 'metricas' && <MetricasGlobais />}
        {separador === 'instituicoes' && <ListaInstituicoes />}
        {separador === 'pagamentos' && <PagamentosLicencaSA />}
        {separador === 'tickets' && <TicketsSA />}
      </main>
    </div>
  )
}
