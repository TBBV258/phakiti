// Acordos de pagamento numa cobrança: criar, acompanhar, PDF e cancelar.
import { useMemo, useState } from 'react'
import { FileDown, Handshake } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/modules/auth/contexto'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'
import { cn } from '@/lib/utils'
import { hojeIso } from '@/modules/emprestimos/situacao'
import { gerarAcordoPdf } from './acordo-pdf'
import { useCancelarAcordo, useCriarAcordo } from './api'
import {
  CORES_ESTADO_ACORDO,
  NOMES_ESTADO_ACORDO,
  NOMES_PERIODICIDADE_ACORDO,
  lerConfiguracaoCobranca,
  type AcordoPagamento,
  type PeriodicidadeAcordo,
} from './tipos'

const dataCurta = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-MZ') : '—')

function somarPeriodos(iso: string, periodicidade: PeriodicidadeAcordo, n: number): string {
  const d = new Date(`${iso}T00:00:00`)
  if (periodicidade === 'semanal') d.setDate(d.getDate() + 7 * n)
  else if (periodicidade === 'quinzenal') d.setDate(d.getDate() + 14 * n)
  else {
    const dia = d.getDate()
    d.setDate(1)
    d.setMonth(d.getMonth() + n)
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    d.setDate(Math.min(dia, ultimo))
  }
  return hojeIso(d)
}

export function FormularioAcordo({
  emprestimoId,
  valorEmAtraso,
  aoFechar,
}: {
  emprestimoId: string
  valorEmAtraso: Decimal
  aoFechar: () => void
}) {
  const { instituicao } = useAuth()
  const cfg = lerConfiguracaoCobranca(instituicao?.configuracoes)
  const criar = useCriarAcordo()
  const [id] = useState(() => crypto.randomUUID())
  const [hoje] = useState(() => hojeIso())
  const minima = valorEmAtraso.mul(cfg.acordo_entrada_minima).toDecimalPlaces(2)
  const [entrada, setEntrada] = useState(() => (minima.gt(0) ? minima.toFixed(2).replace('.', ',') : ''))
  const [dataEntrada, setDataEntrada] = useState(hoje)
  const [prestacoes, setPrestacoes] = useState('3')
  const [periodicidade, setPeriodicidade] = useState<PeriodicidadeAcordo>('mensal')
  const [primeira, setPrimeira] = useState(() => somarPeriodos(hoje, 'mensal', 1))
  const [suspender, setSuspender] = useState(false)
  const [observacoes, setObservacoes] = useState('')
  const [erro, setErro] = useState('')

  const plano = useMemo(() => {
    let e: Decimal
    try { e = entrada.trim() ? parseMZN(entrada) : new Decimal(0) } catch { return null }
    const n = Number(prestacoes)
    if (e.isNaN() || e.lt(0) || !Number.isInteger(n) || n < 1 || !primeira) return null
    const resto = valorEmAtraso.minus(e)
    if (resto.lte(0)) return null
    const parcela = resto.div(n).toDecimalPlaces(2)
    const linhas = Array.from({ length: n }, (_, k) => ({
      numero: k + 1,
      data: somarPeriodos(primeira, periodicidade, k),
      valor: k === n - 1 ? resto.minus(parcela.mul(n - 1)) : parcela,
    }))
    return { entrada: e, linhas }
  }, [entrada, prestacoes, primeira, periodicidade, valorEmAtraso])

  async function guardar() {
    setErro('')
    try {
      if (!plano) throw new Error('Reveja a entrada, o número de prestações e a primeira data.')
      await criar.mutateAsync({
        id,
        emprestimoId,
        entrada: plano.entrada.toFixed(2),
        dataEntrada: plano.entrada.gt(0) ? dataEntrada : null,
        numeroPrestacoes: plano.linhas.length,
        periodicidade,
        primeiraData: primeira,
        suspenderMora: suspender,
        observacoes: observacoes.trim(),
      })
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível criar o acordo.')
    }
  }

  const seletor = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm'
  return (
    <div className="grid gap-3 rounded-md border border-border bg-card p-4">
      <div>
        <p className="flex items-center gap-2 font-semibold"><Handshake size={16} /> Novo acordo de pagamento</p>
        <p className="text-xs text-muted-foreground">
          O cliente reconhece o valor em atraso ({formatMZN(valorEmAtraso)}) e paga-o com uma entrada e algumas
          prestações. O contrato não muda: as prestações normais que vencerem entretanto continuam devidas. O valor
          exacto é confirmado pelo servidor ao gravar.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Entrada (MT){minima.gt(0) && ` · mínimo ${formatMZN(minima)}`}</Label>
          <Input inputMode="decimal" value={entrada} onChange={(e) => setEntrada(e.target.value)} placeholder="0,00" />
        </div>
        <div>
          <Label>Data da entrada</Label>
          <Input type="date" min={hoje} value={dataEntrada} onChange={(e) => setDataEntrada(e.target.value)} />
        </div>
        <div>
          <Label>Prestações do acordo (máx. {cfg.acordo_max_prestacoes})</Label>
          <Input type="number" min={1} max={cfg.acordo_max_prestacoes} value={prestacoes} onChange={(e) => setPrestacoes(e.target.value)} />
        </div>
        <div>
          <Label>Periodicidade</Label>
          <select className={seletor} value={periodicidade} onChange={(e) => setPeriodicidade(e.target.value as PeriodicidadeAcordo)}>
            {(Object.keys(NOMES_PERIODICIDADE_ACORDO) as PeriodicidadeAcordo[]).map((p) => <option key={p} value={p}>{NOMES_PERIODICIDADE_ACORDO[p]}</option>)}
          </select>
        </div>
        <div>
          <Label>Data da 1.ª prestação</Label>
          <Input type="date" min={hoje} value={primeira} onChange={(e) => setPrimeira(e.target.value)} />
        </div>
        <div>
          <Label>Observações</Label>
          <Input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: cliente recebe salário no dia 25" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={suspender} onChange={(e) => setSuspender(e.target.checked)} />
        Não contar juros de mora enquanto o acordo for cumprido
      </label>

      {plano && (
        <div className="rounded-md border border-border">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left"><th className="p-2">N.º</th><th className="p-2">Data limite</th><th className="p-2 text-right">Valor</th></tr></thead>
            <tbody>
              {plano.entrada.gt(0) && <tr className="border-b border-border/60"><td className="p-2">Entrada</td><td className="p-2">{dataCurta(dataEntrada)}</td><td className="p-2 text-right">{formatMZN(plano.entrada)}</td></tr>}
              {plano.linhas.map((l) => <tr key={l.numero} className="border-b border-border/60"><td className="p-2">{l.numero}</td><td className="p-2">{dataCurta(l.data)}</td><td className="p-2 text-right">{formatMZN(l.valor)}</td></tr>)}
            </tbody>
          </table>
          <p className="p-2 text-xs text-muted-foreground">
            Tolerância: o acordo quebra se um pagamento falhar mais de {cfg.acordo_dias_tolerancia} dia(s) depois da data limite.
          </p>
        </div>
      )}
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void guardar()} disabled={criar.isPending || !plano}>{criar.isPending ? 'A gravar…' : 'Gravar acordo'}</Button>
        <Button size="sm" variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </div>
  )
}

export function ResumoAcordo({ acordo }: { acordo: AcordoPagamento }) {
  const { instituicao, tem } = useAuth()
  const cancelar = useCancelarAcordo()
  const [aCancelar, setACancelar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [aGerar, setAGerar] = useState(false)
  const pago = new Decimal(acordo.valor_pago)
  const exigido = new Decimal(acordo.exigido_ate_hoje)
  const total = new Decimal(acordo.valor_acordado)
  const progresso = total.isZero() ? 0 : Decimal.min(pago.div(total).mul(100), 100).toNumber()
  const emFalta = Decimal.max(exigido.minus(pago), 0)

  async function pdf() {
    setErro('')
    setAGerar(true)
    try { await gerarAcordoPdf({ instituicao, acordo }) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.') }
    finally { setAGerar(false) }
  }

  async function confirmarCancelamento() {
    setErro('')
    try {
      await cancelar.mutateAsync({ id: acordo.id, motivo: motivo.trim() })
      setACancelar(false)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível cancelar.')
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <Handshake size={15} /> Acordo de {formatMZN(total)}
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO_ACORDO[acordo.estado])}>{NOMES_ESTADO_ACORDO[acordo.estado]}</span>
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void pdf()} disabled={aGerar}><FileDown size={14} /> {aGerar ? 'A gerar…' : 'Acordo PDF'}</Button>
          {acordo.estado === 'activo' && tem('cobrancas.editar') && !aCancelar && (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setACancelar(true)}>Cancelar acordo</Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Feito a {dataCurta(acordo.criado_em)} · entrada {formatMZN(acordo.entrada)} + {acordo.numero_prestacoes} prestação(ões), {NOMES_PERIODICIDADE_ACORDO[acordo.periodicidade].toLowerCase()}
        {acordo.suspender_mora && ' · sem mora enquanto cumprir'}
        {acordo.motivo_fecho && ` · ${acordo.motivo_fecho}`}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${progresso}%` }} />
      </div>
      <p className="text-xs">
        Pago desde o acordo: <span className="font-semibold">{formatMZN(pago)}</span>
        {acordo.estado === 'activo' && (
          <>
            {' '}· exigido até hoje (acordo + prestações normais): {formatMZN(exigido)}
            {emFalta.gt(0) && <span className="font-semibold text-destructive"> · em falta {formatMZN(emFalta)}</span>}
            {acordo.proxima_data && ` · próximo pagamento ${dataCurta(acordo.proxima_data)}`}
          </>
        )}
      </p>
      <ul className="grid gap-1 text-xs sm:grid-cols-2">
        {acordo.prestacoes.map((p) => (
          <li key={p.id} className="flex justify-between gap-2 rounded bg-muted/40 px-2 py-1">
            <span>{p.numero === 0 ? 'Entrada' : `${p.numero}.ª`} · {dataCurta(p.data_vencimento)}</span>
            <span className="font-mono">{formatMZN(p.valor)}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Os valores pagos são actualizados no cálculo diário ou com "Actualizar agora".</p>
      {aCancelar && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1"><Label>Motivo do cancelamento</Label><Input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>
          <Button size="sm" variant="destructive" onClick={() => void confirmarCancelamento()} disabled={cancelar.isPending || !motivo.trim()}>Confirmar</Button>
          <Button size="sm" variant="outline" onClick={() => setACancelar(false)}>Voltar</Button>
        </div>
      )}
      {erro && <p className="text-destructive">{erro}</p>}
    </div>
  )
}
