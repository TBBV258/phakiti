// Registo rápido de um pagamento a partir do plano de prestações.
// O servidor imputa sempre à prestação mais antiga em aberto (mora → juros → capital),
// por isso o valor proposto liquida todas as prestações até à escolhida.
import { useState } from 'react'
import { Banknote, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/modules/auth/contexto'
import { registarComConfirmacao, useConfirmarPagamento, useRegistarPagamento } from '@/modules/pagamentos/api'
import { ACCEPT_INPUT } from '@/lib/documentos'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'
import { hojeIso } from './situacao'

export interface PrestacaoAPagar {
  numero: number
  /** Valor em aberto desta prestação e das anteriores */
  valorAte: Decimal
  /** Valor em aberto só desta prestação */
  valorDesta: Decimal
}

export default function PagarPrestacao({
  emprestimoId,
  prestacao,
  aoFechar,
}: {
  emprestimoId: string
  prestacao: PrestacaoAPagar
  aoFechar: () => void
}) {
  const { instituicao, tem } = useAuth()
  const registar = useRegistarPagamento(instituicao?.id ?? '')
  const confirmar = useConfirmarPagamento()
  const podeConfirmar = tem('pagamentos.confirmar')
  const [valor, setValor] = useState(() => prestacao.valorAte.toFixed(2).replace('.', ','))
  const [dataPagamento, setDataPagamento] = useState(() => hojeIso())
  const [referencia, setReferencia] = useState('')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [confirmarJa, setConfirmarJa] = useState(podeConfirmar)
  // mantida entre tentativas para não duplicar o pagamento se a rede falhar
  const [chave] = useState(() => crypto.randomUUID())
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const aGuardar = registar.isPending || confirmar.isPending

  async function submeter() {
    setErro('')
    setAviso('')
    let montante: Decimal
    try {
      montante = parseMZN(valor)
      if (montante.isNaN() || montante.lte(0)) throw new Error()
    } catch {
      return setErro('Indique um valor válido.')
    }
    if (!dataPagamento) return setErro('Indique a data do pagamento.')
    if (!ficheiro) return setErro('Anexe o comprovativo.')

    let id: string | null
    try {
      id = await registarComConfirmacao(registar.mutateAsync, {
        emprestimoId,
        valor: montante.toFixed(2),
        dataPagamento,
        referencia,
        chaveIdempotencia: chave,
        ficheiro,
      })
    } catch (e) {
      return setErro(e instanceof Error ? e.message : 'Não foi possível registar o pagamento.')
    }

    if (id === null) {
      // sem ligação: fica na fila; a confirmação exige servidor
      return setAviso(
        'Sem ligação: o pagamento e o comprovativo ficaram guardados neste dispositivo e são enviados quando houver ligação. Depois confirme-o na página Pagamentos.',
      )
    }

    if (confirmarJa) {
      try {
        await confirmar.mutateAsync(id)
      } catch (e) {
        // o pagamento ficou registado como pendente; pode ser confirmado em Pagamentos
        return setAviso(
          `Pagamento registado, mas não confirmado: ${e instanceof Error ? e.message : 'erro desconhecido'}. Confirme-o na página Pagamentos.`,
        )
      }
    }
    aoFechar()
  }

  const varias = !prestacao.valorAte.eq(prestacao.valorDesta)

  return (
    <Card className="grid gap-4 border-primary/40 p-5 md:grid-cols-2 lg:grid-cols-4">
      <div className="flex items-start justify-between gap-3 md:col-span-2 lg:col-span-4">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <Banknote size={18} /> Pagar até à prestação n.º {prestacao.numero}
          </h3>
          <p className="text-xs text-muted-foreground">
            {varias
              ? `Inclui as prestações anteriores em aberto (só a n.º ${prestacao.numero}: ${formatMZN(prestacao.valorDesta)}). `
              : ''}
            O valor é aplicado primeiro à prestação mais antiga em aberto.
          </p>
        </div>
        <Button variant="ghost" size="sm" aria-label="Fechar" onClick={aoFechar}>
          <X size={16} />
        </Button>
      </div>
      <div><Label>Valor (MT)</Label><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
      <div><Label>Data</Label><Input type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} /></div>
      <div><Label>Referência</Label><Input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ex.: n.º da transacção M-Pesa" /></div>
      <div>
        <Label>Comprovativo obrigatório</Label>
        <Input type="file" accept={ACCEPT_INPUT} onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)} />
      </div>
      {podeConfirmar && (
        <label className="flex items-center gap-2 text-sm md:col-span-2 lg:col-span-4">
          <input type="checkbox" checked={confirmarJa} onChange={(e) => setConfirmarJa(e.target.checked)} />
          Confirmar o pagamento já (gera o recibo)
        </label>
      )}
      {erro && <p className="text-sm text-destructive md:col-span-2 lg:col-span-4">{erro}</p>}
      {aviso && <p className="text-sm text-warning md:col-span-2 lg:col-span-4">{aviso}</p>}
      <div className="flex gap-2 md:col-span-2 lg:col-span-4">
        <Button onClick={() => void submeter()} disabled={aGuardar}>
          {aGuardar ? 'A guardar…' : confirmarJa ? 'Registar e confirmar' : 'Registar pagamento'}
        </Button>
        <Button variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </Card>
  )
}
