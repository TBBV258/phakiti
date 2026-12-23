// Cobrança (Fase 5): empréstimos em atraso, contactos e promessas de pagamento.
// As tarefas abrem e fecham sozinhas com o cálculo diário da situação de crédito.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Handshake, MessageCircle, Phone, RefreshCw, Search, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CabecalhoPagina } from '@/components/formulario'
import { useAuth } from '@/modules/auth/contexto'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'
import { cn } from '@/lib/utils'
import { hojeIso } from '@/modules/emprestimos/situacao'
import { FormularioAcordo, ResumoAcordo } from './Acordos'
import {
  MigracaoEmFalta,
  useAcordos,
  useActualizarSituacao,
  useAtribuirCobranca,
  useCobrancas,
  useContactos,
  useRegistarContacto,
  useSituacoesCredito,
  useUtilizadores,
} from './api'
import {
  CORES_BARRA_RISCO,
  CORES_CLASSE_RISCO,
  DESCRICAO_CLASSE_RISCO,
  NOMES_CLASSE_RISCO,
  NOMES_ESTADO_COBRANCA,
  NOMES_RESULTADO_CONTACTO,
  NOMES_TIPO_CONTACTO,
  telefoneDigitos,
  lerConfiguracaoCobranca,
  type AcordoPagamento,
  type ClasseRisco,
  type Cobranca,
  type ResultadoContacto,
  type SituacaoCredito,
  type TipoContacto,
} from './tipos'

const CLASSES: ClasseRisco[] = ['normal', 'atencao', 'risco', 'perda']
const dataCurta = (iso: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('pt-MZ') : '—'

// TODO(confirmar): texto da mensagem de cobrança (tom, menções legais, consentimento do cliente).
function mensagemLembrete(nome: string, instituicao: string, numero: string | null, s: SituacaoCredito | undefined) {
  const valor = s ? formatMZN(s.valor_em_atraso) : ''
  return `Olá ${nome}. A ${instituicao} lembra que o seu empréstimo${numero ? ` ${numero}` : ''} tem ${valor} em atraso. Por favor regularize o pagamento ou contacte-nos. Obrigado.`
}

function FormularioContacto({ cobranca, tipoInicial, aoFechar }: { cobranca: Cobranca; tipoInicial: TipoContacto; aoFechar: () => void }) {
  const registar = useRegistarContacto()
  const [id] = useState(() => crypto.randomUUID())
  const [tipo, setTipo] = useState<TipoContacto>(tipoInicial)
  const [resultado, setResultado] = useState<ResultadoContacto>('sem_resposta')
  const [nota, setNota] = useState('')
  const [promessaData, setPromessaData] = useState('')
  const [promessaValor, setPromessaValor] = useState('')
  const [proxima, setProxima] = useState('')
  const [erro, setErro] = useState('')

  async function guardar() {
    setErro('')
    try {
      let valor: string | null = null
      if (resultado === 'promessa_pagamento') {
        const v = parseMZN(promessaValor)
        if (v.isNaN() || v.lte(0)) throw new Error('Indique o valor prometido.')
        valor = v.toDecimalPlaces(2).toFixed(2)
      }
      await registar.mutateAsync({
        id,
        cobrancaId: cobranca.id,
        tipo,
        resultado,
        nota: nota.trim(),
        promessaData: resultado === 'promessa_pagamento' ? promessaData || null : null,
        promessaValor: valor,
        proximaAccao: proxima || null,
      })
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível registar o contacto.')
    }
  }

  const seletor = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm'
  return (
    <div className="grid gap-3 rounded-md border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Como contactou</Label>
          <select className={seletor} value={tipo} onChange={(e) => setTipo(e.target.value as TipoContacto)}>
            {(Object.keys(NOMES_TIPO_CONTACTO) as TipoContacto[]).map((t) => <option key={t} value={t}>{NOMES_TIPO_CONTACTO[t]}</option>)}
          </select>
        </div>
        <div>
          <Label>Resultado</Label>
          <select className={seletor} value={resultado} onChange={(e) => setResultado(e.target.value as ResultadoContacto)}>
            {(Object.keys(NOMES_RESULTADO_CONTACTO) as ResultadoContacto[]).map((r) => <option key={r} value={r}>{NOMES_RESULTADO_CONTACTO[r]}</option>)}
          </select>
        </div>
      </div>
      {resultado === 'promessa_pagamento' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Data prometida</Label><Input type="date" min={hojeIso()} value={promessaData} onChange={(e) => setPromessaData(e.target.value)} /></div>
          <div><Label>Valor prometido (MT)</Label><Input inputMode="decimal" value={promessaValor} onChange={(e) => setPromessaValor(e.target.value)} placeholder="0,00" /></div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Nota</Label><Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que foi dito" /></div>
        <div><Label>Próxima acção (opcional)</Label><Input type="date" min={hojeIso()} value={proxima} onChange={(e) => setProxima(e.target.value)} /></div>
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void guardar()} disabled={registar.isPending}>{registar.isPending ? 'A guardar…' : 'Guardar contacto'}</Button>
        <Button size="sm" variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </div>
  )
}

function Historico({ cobrancaId, nomes }: { cobrancaId: string; nomes: Map<string, string> }) {
  const { data: contactos = [], isLoading } = useContactos(cobrancaId)
  if (isLoading) return <p className="text-sm text-muted-foreground">A carregar contactos…</p>
  if (contactos.length === 0) return <p className="text-sm text-muted-foreground">Ainda sem contactos registados.</p>
  return (
    <ul className="space-y-2">
      {contactos.map((c) => (
        <li key={c.id} className="rounded-md border border-border bg-card p-3 text-sm">
          <p className="font-semibold">
            {NOMES_TIPO_CONTACTO[c.tipo]} · {NOMES_RESULTADO_CONTACTO[c.resultado]}
            {c.promessa_data && c.promessa_valor && (
              <span className="font-normal"> · promete {formatMZN(c.promessa_valor)} até {dataCurta(c.promessa_data)}</span>
            )}
          </p>
          {c.nota && <p className="text-muted-foreground">{c.nota}</p>}
          <p className="text-xs text-muted-foreground">
            {new Date(c.criado_em).toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'short' })}
            {c.criado_por && nomes.get(c.criado_por) ? ` · ${nomes.get(c.criado_por)}` : ''}
          </p>
        </li>
      ))}
    </ul>
  )
}

function LinhaCobranca({
  cobranca,
  situacao,
  nomes,
  acordos = [],
}: {
  cobranca: Cobranca
  situacao: SituacaoCredito | undefined
  nomes: Map<string, string>
  acordos?: AcordoPagamento[]
}) {
  const { tem, instituicao, perfil } = useAuth()
  const atribuir = useAtribuirCobranca()
  const [painel, setPainel] = useState<null | 'historico' | 'acordo' | TipoContacto>(null)
  const acordoActivo = acordos.find((a) => a.estado === 'activo')
  // acordos feitos durante esta cobrança (o activo ou os fechados desde que abriu)
  const acordosDaCobranca = acordos.filter((a) => a.estado === 'activo' || a.criado_em >= cobranca.aberta_em)
  const [erro, setErro] = useState('')
  const e = cobranca.emprestimo
  const nome = e?.cliente?.nome ?? e?.grupo?.nome ?? '—'
  const telefone = e?.cliente?.telefone
  const aberta = cobranca.estado === 'aberta' || cobranca.estado === 'em_curso'
  const podeContactar = aberta && tem('cobrancas.criar')
  const atrasada = cobranca.proxima_accao !== null && cobranca.proxima_accao <= hojeIso()

  async function atribuirAMim() {
    setErro('')
    try { await atribuir.mutateAsync({ id: cobranca.id, utilizador: perfil?.user_id ?? null }) }
    catch (err) { setErro(err instanceof Error ? err.message : 'Não foi possível atribuir.') }
  }

  const linkWhatsapp = telefone
    ? `https://wa.me/${telefoneDigitos(telefone)}?text=${encodeURIComponent(mensagemLembrete(nome, instituicao?.nome ?? 'instituição', e?.numero ?? null, situacao))}`
    : null

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-start justify-between gap-4 p-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {nome}
            {situacao && (
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_CLASSE_RISCO[situacao.classe_risco])}>
                {NOMES_CLASSE_RISCO[situacao.classe_risco]}
              </span>
            )}
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{NOMES_ESTADO_COBRANCA[cobranca.estado]}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {e ? <Link to={`/app/emprestimos/${e.id}`} className="text-primary hover:underline">{e.numero ?? 'Empréstimo'}</Link> : '—'}
            {telefone && ` · ${telefone}`}
            {e?.grupo && ' · grupo (contacte o representante)'}
          </p>
          <p className="text-xs text-muted-foreground">
            Aberta a {dataCurta(cobranca.aberta_em)}
            {cobranca.atribuida_a && ` · responsável: ${nomes.get(cobranca.atribuida_a) ?? 'utilizador'}`}
            {cobranca.proxima_accao && aberta && (
              <span className={cn(atrasada && 'font-semibold text-destructive')}> · próxima acção {dataCurta(cobranca.proxima_accao)}</span>
            )}
            {cobranca.motivo_fecho && ` · ${cobranca.motivo_fecho}`}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-x-6 text-sm">
          <div><dt className="text-xs text-muted-foreground">Dias de atraso</dt><dd className="font-semibold tabular-nums">{situacao?.dias_atraso ?? cobranca.dias_atraso_inicial}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Em atraso</dt><dd className="font-semibold tabular-nums text-destructive">{formatMZN(situacao?.valor_em_atraso ?? cobranca.valor_em_atraso_inicial)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Capital em dívida</dt><dd className="font-semibold tabular-nums">{situacao ? formatMZN(situacao.capital_em_divida) : '—'}</dd></div>
        </dl>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
        {podeContactar && telefone && (
          <Button size="sm" variant="outline" asChild>
            <a href={`tel:+${telefoneDigitos(telefone)}`} onClick={() => setPainel('chamada')}><Phone size={15} /> Ligar</a>
          </Button>
        )}
        {podeContactar && linkWhatsapp && (
          <Button size="sm" variant="outline" asChild>
            <a href={linkWhatsapp} target="_blank" rel="noreferrer" onClick={() => setPainel('whatsapp')}><MessageCircle size={15} /> WhatsApp</a>
          </Button>
        )}
        {podeContactar && (
          <Button size="sm" variant={painel && painel !== 'historico' && painel !== 'acordo' ? 'default' : 'outline'} onClick={() => setPainel(painel && painel !== 'historico' && painel !== 'acordo' ? null : 'visita')}>
            Registar contacto
          </Button>
        )}
        {podeContactar && !acordoActivo && situacao && Number(situacao.valor_em_atraso) > 0 && (
          <Button size="sm" variant={painel === 'acordo' ? 'default' : 'outline'} onClick={() => setPainel(painel === 'acordo' ? null : 'acordo')}>
            <Handshake size={15} /> Acordo de pagamento
          </Button>
        )}
        {aberta && tem('cobrancas.editar') && cobranca.atribuida_a !== perfil?.user_id && (
          <Button size="sm" variant="ghost" onClick={() => void atribuirAMim()} disabled={atribuir.isPending}><UserCheck size={15} /> Atribuir a mim</Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setPainel(painel === 'historico' ? null : 'historico')}>
          Histórico {painel === 'historico' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </Button>
      </div>
      {erro && <p className="px-4 pb-3 text-sm text-destructive">{erro}</p>}
      {acordosDaCobranca.length > 0 && (
        <div className="space-y-2 border-t border-border px-4 py-3">
          {acordosDaCobranca.map((a) => <ResumoAcordo key={a.id} acordo={a} />)}
        </div>
      )}
      {painel === 'acordo' && situacao && (
        <div className="border-t border-border bg-muted/30 p-4">
          <FormularioAcordo
            emprestimoId={cobranca.emprestimo_id}
            valorEmAtraso={new Decimal(situacao.valor_em_atraso)}
            aoFechar={() => setPainel(null)}
          />
        </div>
      )}
      {painel && painel !== 'acordo' && (
        <div className="space-y-3 border-t border-border bg-muted/30 p-4">
          {painel !== 'historico' && podeContactar && (
            <FormularioContacto key={painel} cobranca={cobranca} tipoInicial={painel} aoFechar={() => setPainel('historico')} />
          )}
          <Historico cobrancaId={cobranca.id} nomes={nomes} />
        </div>
      )}
    </Card>
  )
}

export default function CobrancaPage() {
  const { tem, perfil, instituicao } = useAuth()
  const [abertas, setAbertas] = useState(true)
  const [pesquisa, setPesquisa] = useState('')
  const [classe, setClasse] = useState<ClasseRisco | ''>('')
  const [minhas, setMinhas] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const { data: cobrancas = [], isLoading, error } = useCobrancas(abertas)
  const { data: situacoes = new Map<string, SituacaoCredito>() } = useSituacoesCredito()
  const { data: nomes = new Map<string, string>() } = useUtilizadores()
  const { data: acordos = new Map<string, AcordoPagamento[]>() } = useAcordos()
  const cfg = lerConfiguracaoCobranca(instituicao?.configuracoes)
  const actualizar = useActualizarSituacao()

  const totais = useMemo(() => {
    const porClasse = new Map<ClasseRisco, { quantidade: number; capital: Decimal }>()
    let emAtraso = 0
    let valorAtraso = new Decimal(0)
    let capital = new Decimal(0)
    for (const s of situacoes.values()) {
      if (new Decimal(s.capital_em_divida).isZero()) continue
      const c = porClasse.get(s.classe_risco) ?? { quantidade: 0, capital: new Decimal(0) }
      porClasse.set(s.classe_risco, { quantidade: c.quantidade + 1, capital: c.capital.plus(s.capital_em_divida) })
      capital = capital.plus(s.capital_em_divida)
      if (s.dias_atraso > 0) {
        emAtraso += 1
        valorAtraso = valorAtraso.plus(s.valor_em_atraso)
      }
    }
    return { porClasse, emAtraso, valorAtraso, capital }
  }, [situacoes])

  const lista = cobrancas
    .filter((c) => {
      const s = situacoes.get(c.emprestimo_id)
      const t = pesquisa.trim().toLowerCase()
      const nome = (c.emprestimo?.cliente?.nome ?? c.emprestimo?.grupo?.nome ?? '').toLowerCase()
      return (
        (!classe || s?.classe_risco === classe) &&
        (!minhas || c.atribuida_a === perfil?.user_id) &&
        (!t || nome.includes(t) || (c.emprestimo?.numero ?? '').toLowerCase().includes(t) || (c.emprestimo?.cliente?.telefone ?? '').includes(t))
      )
    })
    .sort((a, b) => (situacoes.get(b.emprestimo_id)?.dias_atraso ?? 0) - (situacoes.get(a.emprestimo_id)?.dias_atraso ?? 0))

  async function recalcular() {
    setMensagem('')
    try {
      const n = await actualizar.mutateAsync()
      setMensagem(`Situação actualizada: ${n} empréstimo(s) activo(s) analisado(s).`)
    } catch (e) {
      setMensagem(e instanceof Error ? e.message : 'Não foi possível actualizar.')
    }
  }

  if (error instanceof MigracaoEmFalta) {
    return (
      <div>
        <CabecalhoPagina titulo="Cobrança" descricao="Empréstimos em atraso, contactos e promessas de pagamento." />
        <Card className="p-6 text-sm text-muted-foreground">{error.message}</Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Cobrança" descricao="Empréstimos em atraso, contactos e promessas de pagamento. A situação é recalculada todos os dias às 05:30.">
        {tem('cobrancas.editar') && (
          <Button variant="outline" onClick={() => void recalcular()} disabled={actualizar.isPending}>
            <RefreshCw size={15} className={cn(actualizar.isPending && 'animate-spin')} /> Actualizar agora
          </Button>
        )}
      </CabecalhoPagina>
      {mensagem && <p className="rounded-md border border-border bg-muted/40 p-3 text-sm">{mensagem}</p>}

      <section className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4"><p className="text-xs text-muted-foreground">Empréstimos em atraso</p><p className="mt-1 font-display text-2xl font-semibold tabular-nums">{totais.emAtraso}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted-foreground">Valor em atraso</p><p className="mt-1 font-display text-xl font-semibold tabular-nums text-destructive">{formatMZN(totais.valorAtraso)}</p></Card>
          <Card className="col-span-2 p-4"><p className="text-xs text-muted-foreground">Capital em dívida (carteira activa)</p><p className="mt-1 font-display text-xl font-semibold tabular-nums">{formatMZN(totais.capital)}</p></Card>
        </div>
        <Card className="p-4">
          <p className="text-sm font-semibold">Carteira por classe de risco</p>
          <ul className="mt-3 space-y-2">
            {CLASSES.map((c) => {
              const v = totais.porClasse.get(c)
              const largura = totais.capital.isZero() || !v ? 0 : v.capital.div(totais.capital).mul(100).toNumber()
              return (
                <li key={c} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
                  <span title={DESCRICAO_CLASSE_RISCO[c]}>{NOMES_CLASSE_RISCO[c]}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-muted">
                    <span className={cn('block h-full rounded-full', CORES_BARRA_RISCO[c])} style={{ width: `${v ? Math.max(largura, 2) : 0}%` }} />
                  </span>
                  <span className="font-mono text-xs tabular-nums">{formatMZN(v?.capital ?? 0)} <span className="text-muted-foreground">({v?.quantidade ?? 0})</span></span>
                </li>
              )
            })}
          </ul>
          {/* TODO(confirmar): classes e limiares de dias segundo o Banco de Moçambique */}
          <p className="mt-3 text-xs text-muted-foreground">
            Atenção: {cfg.limiar_atencao}–{cfg.limiar_risco - 1} dias · Risco: {cfg.limiar_risco}–{cfg.limiar_perda - 1} dias · Perda provável: {cfg.limiar_perda} dias ou mais
            {' · '}mora {cfg.taxa_mora_anual > 0 ? `${(cfg.taxa_mora_anual * 100).toFixed(2).replace('.', ',')}% ao ano` : 'desligada'}
            {tem('configuracoes.ler') && <> · <Link to="/app/configuracoes" className="text-primary hover:underline">alterar</Link></>}
          </p>
        </Card>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-md border border-border p-0.5">
          <button type="button" className={cn('rounded px-3 py-1.5 text-sm font-semibold', abertas ? 'bg-primary-soft text-primary-soft-foreground' : 'text-muted-foreground')} onClick={() => setAbertas(true)}>Em curso</button>
          <button type="button" className={cn('rounded px-3 py-1.5 text-sm font-semibold', !abertas ? 'bg-primary-soft text-primary-soft-foreground' : 'text-muted-foreground')} onClick={() => setAbertas(false)}>Fechadas</button>
        </div>
        <div className="relative min-w-56 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Pesquisar por nome, número ou telefone" value={pesquisa} onChange={(e) => setPesquisa(e.target.value)} />
        </div>
        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={classe} onChange={(e) => setClasse(e.target.value as ClasseRisco | '')}>
          <option value="">Todas as classes</option>
          {CLASSES.filter((c) => c !== 'normal').map((c) => <option key={c} value={c}>{NOMES_CLASSE_RISCO[c]}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={minhas} onChange={(e) => setMinhas(e.target.checked)} /> Só as minhas</label>
      </div>

      {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}

      <div className="space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
        {lista.map((c) => <LinhaCobranca key={c.id} cobranca={c} situacao={situacoes.get(c.emprestimo_id)} nomes={nomes} acordos={acordos.get(c.emprestimo_id)} />)}
        {!isLoading && lista.length === 0 && (
          <Card className="p-10 text-center text-sm text-muted-foreground">
            {abertas ? 'Nenhum empréstimo em atraso. As cobranças aparecem aqui quando uma prestação vence sem pagamento.' : 'Sem cobranças fechadas.'}
          </Card>
        )}
      </div>
    </div>
  )
}
