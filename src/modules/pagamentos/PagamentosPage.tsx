import { useState } from 'react'
import { Banknote, CheckCircle2, FileDown, RotateCcw, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/modules/auth/contexto'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'
import { abrirFicheiro } from '@/lib/documentos'
import { cn } from '@/lib/utils'
import { gerarRecibo } from './recibo-pdf'
import { NOMES_ESTADO_PAGAMENTO, reciboDe, type Pagamento } from './tipos'
import {
  useConfirmarPagamento,
  useEmprestimosParaPagamento,
  useEstornarPagamento,
  usePagamentos,
  registarComConfirmacao,
  useRegistarPagamento,
} from './api'

export default function PagamentosPage() {
  const { instituicao, tem } = useAuth()
  const { data: pagamentos = [], isLoading, error } = usePagamentos()
  const { data: emprestimos = [] } = useEmprestimosParaPagamento()
  const registar = useRegistarPagamento(instituicao?.id ?? '')
  const confirmar = useConfirmarPagamento()
  const estornar = useEstornarPagamento()
  const [emprestimoId, setEmprestimoId] = useState('')
  const [valor, setValor] = useState('')
  const [dataPagamento, setDataPagamento] = useState('')
  const [referencia, setReferencia] = useState('')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [motivoEstorno, setMotivoEstorno] = useState('')
  const [estornoId, setEstornoId] = useState('')
  const [chaveIdempotencia, setChaveIdempotencia] = useState('')
  // muda a cada registo para limpar o campo do ficheiro
  const [chaveFicheiro, setChaveFicheiro] = useState(0)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [erroEstorno, setErroEstorno] = useState('')
  const [aGerarRecibo, setAGerarRecibo] = useState('')

  async function submeter() {
    setErro('')
    setAviso('')
    if (!emprestimoId) return setErro('Seleccione o empréstimo.')
    if (!dataPagamento) return setErro('Indique a data do pagamento.')
    if (!ficheiro) return setErro('Anexe o comprovativo.')
    let montante: Decimal
    try {
      montante = parseMZN(valor)
      if (montante.isNaN() || montante.isNegative() || montante.lte(0)) throw new Error()
    } catch {
      setErro('Indique um valor válido.')
      return
    }
    try {
      const chave = chaveIdempotencia || crypto.randomUUID()
      setChaveIdempotencia(chave)
      const id = await registarComConfirmacao(registar.mutateAsync, {
        emprestimoId,
        valor: montante.toFixed(2),
        dataPagamento,
        referencia,
        chaveIdempotencia: chave,
        ficheiro,
        rotulo: emprestimos.find((e) => e.id === emprestimoId)?.numero ?? undefined,
      })
      if (id === null) {
        setAviso('Sem ligação: o pagamento e o comprovativo ficaram guardados neste dispositivo e são enviados quando houver ligação. Depois confirme-o aqui.')
      }
      setValor('')
      setReferencia('')
      setFicheiro(null)
      setChaveFicheiro((k) => k + 1)
      setChaveIdempotencia('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível registar o pagamento.')
    }
  }

  async function confirmarPagamento(id: string) {
    setErro('')
    try { await confirmar.mutateAsync(id) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível confirmar o pagamento.') }
  }

  async function executarEstorno() {
    setErroEstorno('')
    if (!motivoEstorno.trim()) return setErroEstorno('Indique o motivo do estorno.')
    try {
      await estornar.mutateAsync({ id: estornoId, motivo: motivoEstorno.trim() })
      setEstornoId('')
      setMotivoEstorno('')
    } catch (e) { setErroEstorno(e instanceof Error ? e.message : 'Não foi possível estornar o pagamento.') }
  }

  async function descarregarRecibo(p: Pagamento) {
    const recibo = reciboDe(p)
    if (!recibo) return
    setErro('')
    setAGerarRecibo(p.id)
    try {
      await gerarRecibo({ instituicao, pagamento: p, recibo })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o recibo.')
    } finally {
      setAGerarRecibo('')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Pagamentos</h1>
        <p className="text-sm text-muted-foreground">Registe, confirme e estorne pagamentos com comprovativo.</p>
      </div>

      {tem('pagamentos.criar') && (
        <Card className="grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-4">
            <h2 className="flex items-center gap-2 font-semibold"><Banknote size={18} /> Novo pagamento</h2>
          </div>
          <div>
            <Label>Empréstimo</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={emprestimoId} onChange={(e) => setEmprestimoId(e.target.value)}>
              <option value="">Seleccione…</option>
              {emprestimos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.numero ?? e.id.slice(0, 8)} · {e.cliente?.nome ?? e.grupo?.nome ?? 'Sem destinatário'}
                </option>
              ))}
            </select>
          </div>
          <div><Label>Valor (MT)</Label><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
          <div><Label>Data</Label><Input type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} /></div>
          <div><Label>Referência</Label><Input value={referencia} onChange={(e) => setReferencia(e.target.value)} /></div>
          <div className="lg:col-span-2">
            <Label>Comprovativo obrigatório</Label>
            <Input key={chaveFicheiro} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)} />
          </div>
          {erro && <p className="text-sm text-destructive lg:col-span-4">{erro}</p>}
          {aviso && <p className="text-sm text-warning lg:col-span-4">{aviso}</p>}
          <div className="lg:col-span-4">
            <Button onClick={() => void submeter()} disabled={registar.isPending}>
              <Upload size={16} /> {registar.isPending ? 'A guardar…' : 'Registar pagamento'}
            </Button>
          </div>
        </Card>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">A carregar pagamentos…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}

      <div className="space-y-3">
        {pagamentos.map((p) => (
          <Card key={p.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-semibold">{p.emprestimo?.cliente?.nome ?? p.emprestimo?.grupo?.nome ?? 'Empréstimo'}</p>
              <p className="text-sm text-muted-foreground">
                {p.tipo === 'estorno' ? 'Estorno · ' : ''}
                {p.emprestimo?.numero ?? 'Sem número'} · {p.data_pagamento} · {NOMES_ESTADO_PAGAMENTO[p.estado]}
                {reciboDe(p) && p.tipo === 'normal' ? ` · Recibo n.º ${reciboDe(p)!.numero}` : ''}
              </p>
              {p.tipo === 'estorno' && p.motivo_estorno && (
                <p className="text-xs text-muted-foreground">Motivo: {p.motivo_estorno}</p>
              )}
              <p className={cn('mt-1 font-mono font-bold', p.tipo === 'estorno' ? 'text-destructive' : p.estado === 'estornado' ? 'text-muted-foreground line-through' : 'text-primary')}>
                {p.tipo === 'estorno' ? '− ' : ''}{formatMZN(new Decimal(p.valor))}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.comprovativo_path && (
                <Button variant="outline" size="sm" onClick={() => void abrirFicheiro(p.comprovativo_path!)}>
                  Ver comprovativo
                </Button>
              )}
              {p.tipo === 'normal' && reciboDe(p) && (
                <Button variant="outline" size="sm" onClick={() => void descarregarRecibo(p)} disabled={aGerarRecibo === p.id}>
                  <FileDown size={15} /> {aGerarRecibo === p.id ? 'A gerar…' : 'Recibo PDF'}
                </Button>
              )}
              {p.estado === 'pendente' && tem('pagamentos.confirmar') && (
                <Button size="sm" onClick={() => void confirmarPagamento(p.id)} disabled={confirmar.isPending}>
                  <CheckCircle2 size={15} /> Confirmar
                </Button>
              )}
              {p.tipo === 'normal' && p.estado === 'confirmado' && tem('pagamentos.confirmar') && (
                <Button size="sm" variant="outline" onClick={() => setEstornoId(p.id)}>
                  <RotateCcw size={15} /> Estornar
                </Button>
              )}
            </div>
          </Card>
        ))}
        {!isLoading && pagamentos.length === 0 && (
          <Card className="p-10 text-center text-sm text-muted-foreground">Ainda não existem pagamentos.</Card>
        )}
      </div>

      {estornoId && (
        <Card className="grid gap-3 p-4 md:grid-cols-[1fr_auto_auto]">
          <div>
            <Label>Motivo do estorno</Label>
            <Input value={motivoEstorno} onChange={(e) => setMotivoEstorno(e.target.value)} aria-invalid={!!erroEstorno} />
            {erroEstorno && <p className="mt-1 text-sm text-destructive">{erroEstorno}</p>}
          </div>
          <Button className="self-end" onClick={() => void executarEstorno()} disabled={estornar.isPending}>Confirmar estorno</Button>
          <Button className="self-end" variant="outline" onClick={() => { setEstornoId(''); setMotivoEstorno(''); setErroEstorno('') }}>Cancelar</Button>
        </Card>
      )}
    </div>
  )
}
