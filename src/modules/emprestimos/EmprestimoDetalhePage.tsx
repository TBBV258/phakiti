import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, FileDown, FileWarning, Landmark, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/modules/auth/contexto'
import { abrirFicheiro } from '@/lib/documentos'
import { formatMZN, Decimal } from '@/lib/money'
import { cn } from '@/lib/utils'
import { gerarPlanoPrestacoes } from './documentos-pdf'
import { PontuacaoRisco } from '@/modules/clientes/Pontuacao'
import PagarPrestacao, { type PrestacaoAPagar } from './PagarPrestacao'
import Renegociacoes from './Renegociacoes'
import SituacaoAtraso from '@/modules/cobranca/SituacaoAtraso'
import { CORES_ESTADO_PRESTACAO, NOMES_ESTADO_PRESTACAO, jurosPrevistos, resumoGanho, situacaoPrestacoes } from './situacao'
import {
  useAlocacoes,
  useAprovacoes,
  useDesembolsar,
  useEmprestimo,
  useGarantias,
  useGuardarGarantia,
  usePrestarAprovacao,
  usePrestacoes,
} from './api'
import { NOMES_ESTADO_EMPRESTIMO, NOMES_METODO, type TipoGarantia } from './tipos'

export default function EmprestimoDetalhePage() {
  const { id = '' } = useParams()
  const { instituicao, tem } = useAuth()
  const { data: emprestimo, isLoading: aCarregar, error: erroEmprestimo, refetch } = useEmprestimo(id)
  const { data: prestacoes = [] } = usePrestacoes(id)
  const idsPrestacoes = useMemo(() => prestacoes.map((p) => p.id), [prestacoes])
  const { data: alocacoes = [] } = useAlocacoes(id, idsPrestacoes)
  const situacao = useMemo(() => situacaoPrestacoes(prestacoes, alocacoes), [prestacoes, alocacoes])
  // valor em aberto acumulado até cada prestação (o servidor paga as mais antigas primeiro)
  const aPagar = useMemo(() => {
    const mapa = new Map<string, PrestacaoAPagar>()
    let acumulado = new Decimal(0)
    const ordem = [...prestacoes]
      .filter((p) => !p.substituida_em)
      .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento) || a.numero - b.numero)
    for (const p of ordem) {
      const desta = situacao.get(p.id)?.emAberto ?? new Decimal(0)
      acumulado = acumulado.plus(desta)
      if (desta.gt(0)) mapa.set(p.id, { numero: p.numero, valorAte: acumulado, valorDesta: desta })
    }
    return mapa
  }, [prestacoes, situacao])
  const resumo = useMemo(() => resumoGanho(prestacoes, situacao), [prestacoes, situacao])
  const [prestacaoAPagar, setPrestacaoAPagar] = useState<PrestacaoAPagar | null>(null)
  const { data: aprovacoes = [] } = useAprovacoes(id)
  const { data: garantias = [] } = useGarantias(id)
  const decidir = usePrestarAprovacao()
  const desembolsar = useDesembolsar()
  const guardarGarantia = useGuardarGarantia(instituicao?.id ?? '', id)
  const [observacoes, setObservacoes] = useState('')
  const [mostrarGarantia, setMostrarGarantia] = useState(false)
  const [tipo, setTipo] = useState<TipoGarantia>('pessoal')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [referencia, setReferencia] = useState('')
  const [estadoGarantia, setEstadoGarantia] = useState<'registada' | 'pendente'>('pendente')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [erro, setErro] = useState('')

  const [aGerarPdf, setAGerarPdf] = useState(false)

  const podePagar = tem('pagamentos.criar')

  if (erroEmprestimo)
    return (
      <Card className="space-y-3 p-6">
        <p className="font-semibold">Não foi possível abrir o empréstimo.</p>
        <p className="text-sm text-muted-foreground">{erroEmprestimo.message}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar de novo</Button>
      </Card>
    )
  if (!emprestimo && !aCarregar)
    return (
      <Card className="space-y-3 p-6">
        <p className="font-semibold">Empréstimo não encontrado</p>
        <p className="text-sm text-muted-foreground">Pode ter sido removido ou pertencer a outra instituição.</p>
        <Button variant="outline" size="sm" asChild><Link to="/app/emprestimos">Ver empréstimos</Link></Button>
      </Card>
    )
  if (!emprestimo) return <p className="text-sm text-muted-foreground">A carregar empréstimo…</p>

  async function decidirPedido(decisao: 'aprovado' | 'rejeitado') {
    setErro('')
    try { await decidir.mutateAsync({ id, decisao, observacoes }) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível guardar a decisão.') }
  }

  async function adicionarGarantia() {
    setErro('')
    try {
      await guardarGarantia.mutateAsync({
        tipo, descricao: descricao.trim(), valor_estimado: valor.trim() ? valor : null,
        registo_referencia: referencia.trim() || null, estado: estadoGarantia, ficheiro,
      })
      setMostrarGarantia(false)
      setDescricao('')
      setValor('')
      setReferencia('')
      setFicheiro(null)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível guardar a garantia.') }
  }

  async function descarregarPlano() {
    if (!emprestimo) return
    setErro('')
    setAGerarPdf(true)
    try {
      await gerarPlanoPrestacoes({ instituicao, emprestimo, prestacoes, situacao })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.')
    } finally {
      setAGerarPdf(false)
    }
  }

  async function executarDesembolso() {
    setErro('')
    try { await desembolsar.mutateAsync(id) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Desembolso bloqueado.') }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{emprestimo.numero ?? (['pedido', 'em_analise'].includes(emprestimo.estado) ? 'Sem número: é atribuído na aprovação' : 'Número por atribuir')}</p>
          <h1 className="font-display text-2xl font-bold">{emprestimo.cliente?.nome ?? emprestimo.grupo?.nome}</h1>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">{NOMES_ESTADO_EMPRESTIMO[emprestimo.estado]}</span>
      </div>

      {erro && <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Produto</p><p className="mt-1 font-semibold">{emprestimo.produto?.nome}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Montante</p><p className="mt-1 font-bold text-primary">{formatMZN(new Decimal(String(emprestimo.valor_principal)))}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Método</p><p className="mt-1 font-semibold">{NOMES_METODO[emprestimo.metodo_amortizacao]}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Prazo</p><p className="mt-1 font-semibold">{emprestimo.prazo_prestacoes} prestações</p>{prestacoes.some((p) => p.renegociacao_id) && <p className="text-xs text-muted-foreground">Plano alterado por renegociação</p>}</Card>
      </div>

      {/* Ganho da instituição: os juros do empréstimo */}
      {prestacoes.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Total a receber</p>
            <p className="mt-1 font-mono font-bold">{formatMZN(resumo.totalReceber)}</p>
            <p className="text-xs text-muted-foreground">Capital {formatMZN(resumo.capital)} + juros</p>
          </Card>
          <Card className="border-primary/40 bg-primary-soft/40 p-4">
            <p className="text-xs text-muted-foreground">Ganho previsto (juros)</p>
            <p className="mt-1 font-mono font-bold text-primary">{formatMZN(resumo.juros)}</p>
            <p className="text-xs text-muted-foreground">
              {resumo.capital.isZero() ? '' : `${resumo.juros.div(resumo.capital).mul(100).toFixed(1).replace('.', ',')}% do capital`}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Juros já recebidos</p>
            <p className="mt-1 font-mono font-bold">{formatMZN(resumo.jurosRecebidos)}</p>
            <p className="text-xs text-muted-foreground">Total recebido {formatMZN(resumo.pago)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Em dívida</p>
            <p className="mt-1 font-mono font-bold">{formatMZN(resumo.emDivida)}</p>
            <p className="text-xs text-muted-foreground">Falta receber de juros {formatMZN(Decimal.max(resumo.juros.minus(resumo.jurosRecebidos), 0))}</p>
          </Card>
        </div>
      ) : (
        <Card className="border-primary/40 bg-primary-soft/40 p-4">
          <p className="text-xs text-muted-foreground">Ganho previsto (juros)</p>
          <p className="mt-1 font-mono font-bold text-primary">{formatMZN(jurosPrevistos(emprestimo))}</p>
          <p className="text-xs text-muted-foreground">Calculado pelas condições do pedido; o plano definitivo é gerado no desembolso.</p>
        </Card>
      )}

      {(emprestimo.estado === 'pedido' || emprestimo.estado === 'em_analise') && emprestimo.cliente && tem('clientes.ler') && (
        <PontuacaoRisco clienteId={emprestimo.cliente.id} compacto />
      )}

      {(emprestimo.estado === 'pedido' || emprestimo.estado === 'em_analise') && tem('emprestimos.aprovar') && (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 font-semibold"><Landmark size={18} /> Decisão de alçada</h2>
          <div className="mt-3"><Label>Observações</Label><Input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} /></div>
          <div className="mt-3 flex gap-2">
            <Button onClick={() => void decidirPedido('aprovado')} disabled={decidir.isPending}><CheckCircle2 size={16} /> Aprovar</Button>
            <Button variant="destructive" onClick={() => void decidirPedido('rejeitado')} disabled={decidir.isPending}>Rejeitar</Button>
          </div>
        </Card>
      )}

      {emprestimo.estado === 'aprovado' && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} /> Pronto para desembolso</h2>
            <p className="text-sm text-muted-foreground">O servidor bloqueia documentos em falta e garantias pendentes.</p>
          </div>
          {tem('emprestimos.editar') && <Button onClick={() => void executarDesembolso()} disabled={desembolsar.isPending}>
            {desembolsar.isPending ? 'A desembolsar…' : 'Desembolsar'}
          </Button>}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Garantias</h2>
            {tem('emprestimos.editar') && <Button variant="outline" size="sm" onClick={() => setMostrarGarantia(true)}>Adicionar</Button>}
          </div>
          {mostrarGarantia && (
            <div className="mt-4 grid gap-3 rounded-md border p-3">
              <div><Label>Tipo</Label><select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={tipo} onChange={(e) => setTipo(e.target.value as TipoGarantia)}>
                <option value="pessoal">Pessoal</option><option value="solidaria">Solidária</option><option value="fiador">Fiador</option><option value="veiculo">Veículo</option><option value="equipamento">Equipamento</option><option value="imovel">Imóvel</option><option value="processo_notarial">Processo notarial</option><option value="outro">Outro</option>
              </select></div>
              <div><Label>Descrição</Label><Input value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
              <div><Label>Valor estimado</Label><Input value={valor} onChange={(e) => setValor(e.target.value)} /></div>
              <div><Label>Referência de registo</Label><Input value={referencia} onChange={(e) => setReferencia(e.target.value)} /></div>
              <label className="text-sm"><input type="checkbox" checked={estadoGarantia === 'registada'} onChange={(e) => setEstadoGarantia(e.target.checked ? 'registada' : 'pendente')} /> Garantia registada</label>
              <div><Label>Processo notarial/documento</Label><Input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)} /></div>
              <div className="flex gap-2"><Button size="sm" onClick={() => void adicionarGarantia()} disabled={guardarGarantia.isPending || !descricao.trim()}>{guardarGarantia.isPending ? 'A guardar…' : 'Guardar'}</Button><Button size="sm" variant="outline" onClick={() => setMostrarGarantia(false)}>Cancelar</Button></div>
            </div>
          )}
          <div className="mt-3 space-y-2">
            {garantias.map((g) => <div key={g.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
              <div><p className="font-semibold">{g.descricao}</p><p className="text-xs text-muted-foreground">{g.tipo} · {g.estado}</p></div>
              {g.ficheiro_path && <Button variant="outline" size="sm" onClick={() => void abrirFicheiro(g.ficheiro_path!)}>Abrir</Button>}
            </div>)}
            {garantias.length === 0 && <p className="text-sm text-muted-foreground">Sem garantias registadas.</p>}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 font-semibold"><FileWarning size={18} /> Aprovações</h2>
          <div className="mt-3 space-y-2">{aprovacoes.map((a) => (
            <div key={a.id} className="rounded-md border p-3"><p className="font-semibold">{a.estado}</p>{a.observacoes && <p className="text-sm text-muted-foreground">{a.observacoes}</p>}</div>
          ))}{aprovacoes.length === 0 && <p className="text-sm text-muted-foreground">Sem decisões registadas.</p>}</div>
        </Card>
      </div>

      {prestacoes.length > 0 && <SituacaoAtraso emprestimoId={emprestimo.id} />}

      {prestacoes.length > 0 && <Renegociacoes emprestimo={emprestimo} emDivida={resumo.emDivida} />}

      {prestacoes.length > 0 && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Plano de prestações</h2>
            <Button variant="outline" size="sm" onClick={() => void descarregarPlano()} disabled={aGerarPdf}>
              <FileDown size={15} /> {aGerarPdf ? 'A gerar…' : 'Plano em PDF'}
            </Button>
          </div>
          {prestacaoAPagar && (
            <div className="mt-4">
              <PagarPrestacao
                key={prestacaoAPagar.numero}
                emprestimoId={emprestimo.id}
                prestacao={prestacaoAPagar}
                aoFechar={() => setPrestacaoAPagar(null)}
              />
            </div>
          )}
          <div className="mt-3 max-h-[32rem] overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-2">N.º</th>
                  <th className="p-2">Vencimento</th>
                  <th className="p-2 text-right">Capital</th>
                  <th className="p-2 text-right">Juros (ganho)</th>
                  <th className="p-2 text-right">Total</th>
                  <th className="p-2 text-right">Pago</th>
                  <th className="p-2 text-right">Saldo após prestação</th>
                  <th className="p-2">Situação</th>
                  {emprestimo.estado === 'activo' && podePagar && <th className="p-2"><span className="sr-only">Acções</span></th>}
                </tr>
              </thead>
              <tbody>
                {prestacoes.map((p) => {
                  const s = situacao.get(p.id)
                  return (
                    <tr key={p.id} className={cn('border-b border-border/60', p.substituida_em && 'text-muted-foreground opacity-70')}>
                      <td className="p-2">{p.numero}</td>
                      <td className="p-2">{p.data_vencimento}</td>
                      <td className="p-2 text-right">{formatMZN(new Decimal(p.capital))}</td>
                      <td className="p-2 text-right">{formatMZN(new Decimal(p.juros))}</td>
                      <td className="p-2 text-right font-semibold">{formatMZN(new Decimal(p.total))}</td>
                      <td className="p-2 text-right">{s && s.pago.gt(0) ? formatMZN(s.pago) : '—'}</td>
                      <td className="p-2 text-right">{formatMZN(new Decimal(p.saldo))}</td>
                      <td className="p-2">
                        {s && (
                          <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO_PRESTACAO[s.estado])}>
                            {NOMES_ESTADO_PRESTACAO[s.estado]}
                          </span>
                        )}
                      </td>
                      {emprestimo.estado === 'activo' && podePagar && (
                        <td className="p-2 text-right">
                          {aPagar.get(p.id) && (
                            <Button
                              size="sm"
                              variant={prestacaoAPagar?.numero === p.numero ? 'default' : 'outline'}
                              onClick={() => setPrestacaoAPagar(aPagar.get(p.id)!)}
                            >
                              Pagar
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-semibold">
                  <td className="p-2" colSpan={2}>Total</td>
                  <td className="p-2 text-right">{formatMZN(resumo.capital)}</td>
                  <td className="p-2 text-right text-primary">{formatMZN(resumo.juros)}</td>
                  <td className="p-2 text-right">{formatMZN(resumo.totalReceber)}</td>
                  <td className="p-2 text-right">{formatMZN(resumo.pago)}</td>
                  <td className="p-2" colSpan={emprestimo.estado === 'activo' && podePagar ? 3 : 2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
