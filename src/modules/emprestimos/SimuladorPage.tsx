import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Calculator, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'
import { calcularAmortizacao, type Periodicidade } from '@/lib/amortizacao'
import { useClientes } from '@/modules/clientes/api'
import { useCriarEmprestimo, useProdutos } from './api'
import type { ProdutoCredito } from './tipos'

const DIAS_PERIODO: Record<Periodicidade, number> = { semanal: 7, quinzenal: 14, mensal: 30, unico: 0 }

function inicioDoPlano(primeiroVencimento: string, p: Periodicidade): Date {
  const d = new Date(`${primeiroVencimento}T00:00:00`)
  d.setDate(d.getDate() - DIAS_PERIODO[p])
  return d
}

export default function SimuladorPage() {
  const navigate = useNavigate()
  const { data: produtos = [] } = useProdutos()
  const { data: clientes = [] } = useClientes('', '')
  const criar = useCriarEmprestimo()
  const [produtoId, setProdutoId] = useState('')
  const [clienteId, setClienteId] = useState('')
  const [capital, setCapital] = useState('')
  const [prazo, setPrazo] = useState('')
  const [primeiroVencimento, setPrimeiroVencimento] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  )
  const [finalidade, setFinalidade] = useState('')
  const [erro, setErro] = useState('')

  const produto = produtos.find((p) => p.id === produtoId)
  const plano = useMemo(() => {
    if (!produto || !capital || !prazo) return null
    try {
      const periodicidade = produto.periodicidade as Periodicidade
      return calcularAmortizacao(
        produto.metodo_amortizacao,
        parseMZN(capital),
        new Decimal(String(produto.taxa_mensal)),
        Number(prazo),
        // o plano conta a partir de um período antes do 1.º vencimento escolhido
        inicioDoPlano(primeiroVencimento, periodicidade),
        periodicidade,
      )
    } catch {
      return null
    }
  }, [produto, capital, prazo, primeiroVencimento])

  function seleccionarProduto(p: ProdutoCredito) {
    setProdutoId(p.id)
    setPrazo(String(p.prazo_min))
    setCapital(String(p.montante_min))
  }

  async function gerarFinc() {
    if (!produto || !plano || !capital) return
    const { jsPDF } = await import('jspdf')
    const cliente = clientes.find((c) => c.id === clienteId)
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
    pdf.setFontSize(16)
    pdf.text('FINC - Ficha de Informacao Normalizada de Credito', 105, 18, { align: 'center' })
    pdf.setFontSize(9)
    pdf.text('Documento para demonstracao; sujeito a validacao legal TODO(confirmar)', 105, 24, { align: 'center' })
    pdf.setFontSize(11)
    pdf.text(`Cliente: ${cliente?.nome ?? '—'}`, 15, 38)
    pdf.text(`Produto: ${produto.nome}`, 15, 45)
    pdf.text(`Montante: ${formatMZN(parseMZN(capital))}`, 15, 52)
    pdf.text(`Prazo: ${prazo} prestacoes`, 105, 52)
    pdf.text(`TAN: ${plano.tan.mul(100).toFixed(2)}%`, 15, 59)
    pdf.text(`TAEG aproximada: ${plano.taeg.toFixed(2)}%`, 105, 59)

    let y = 72
    pdf.setFontSize(9)
    pdf.text('N.', 15, y)
    pdf.text('Vencimento', 28, y)
    pdf.text('Capital', 78, y)
    pdf.text('Juros', 115, y)
    pdf.text('Total', 150, y)
    y += 6
    for (const p of plano.prestacoes) {
      if (y > 278) {
        pdf.addPage()
        y = 20
      }
      pdf.text(String(p.numero), 15, y)
      pdf.text(p.dataVencimento.toLocaleDateString('pt-MZ'), 28, y)
      pdf.text(formatMZN(p.capital), 78, y)
      pdf.text(formatMZN(p.juros), 115, y)
      pdf.text(formatMZN(p.total), 150, y)
      y += 6
    }
    pdf.setFontSize(11)
    pdf.text(`Total a pagar: ${formatMZN(plano.totalPagar)}`, 195, Math.min(y + 8, 288), { align: 'right' })
    pdf.save('FINC.pdf')
  }

  async function criarPedido() {
    setErro('')
    if (!produto || !clienteId || !capital || !prazo) {
      setErro('Seleccione o produto e o cliente e indique o montante.')
      return
    }
    try {
      const id = await criar.mutateAsync({
        id: crypto.randomUUID(),
        cliente_id: clienteId,
        produto_id: produto.id,
        valor_principal: parseMZN(capital).toFixed(2),
        taxa_mensal: String(produto.taxa_mensal),
        metodo_amortizacao: produto.metodo_amortizacao,
        periodicidade: produto.periodicidade,
        prazo_prestacoes: Number(prazo),
        data_primeiro_vencimento: primeiroVencimento,
        finalidade,
        observacoes: null,
      })
      navigate(`/app/emprestimos/${id}`)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível criar o pedido.')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Simulador de crédito</h1>
        <p className="text-sm text-muted-foreground">Calcule e gere o pedido de empréstimo.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card className="space-y-4 p-5">
          <div><Label>Produto</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={produtoId} onChange={(e) => {
              const p = produtos.find((x) => x.id === e.target.value)
              if (p) seleccionarProduto(p)
            }}>
              <option value="">Seleccione…</option>
              {produtos.filter((p) => p.activo === 'activo').map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </div>
          <div><Label>Cliente</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">Seleccione…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div><Label>Montante (MZN)</Label><Input value={capital} onChange={(e) => setCapital(e.target.value)} placeholder="25 000" /></div>
          <div><Label>N.º de prestações</Label><Input type="number" min="1" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></div>
          <div><Label>Primeiro vencimento</Label><Input type="date" value={primeiroVencimento} onChange={(e) => setPrimeiroVencimento(e.target.value)} /></div>
          <div><Label>Finalidade</Label><Input value={finalidade} onChange={(e) => setFinalidade(e.target.value)} /></div>
          {erro && <p className="text-sm text-destructive">{erro}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void criarPedido()} disabled={criar.isPending}>
              {criar.isPending ? 'A guardar…' : 'Criar pedido'}
            </Button>
            <Button variant="outline" onClick={() => void gerarFinc()} disabled={!plano}><FileText size={16} /> FINC PDF</Button>
          </div>
        </Card>

        <Card className="p-5">
          {!plano ? (
            <div className="flex min-h-64 flex-col items-center justify-center text-muted-foreground">
              <Calculator size={28} /><p className="mt-2 text-sm">Preencha os dados para calcular o plano.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Card className="p-3"><p className="text-xs text-muted-foreground">Capital</p><p className="mt-1 font-bold">{formatMZN(plano.totalCapital)}</p></Card>
                <Card className="p-3"><p className="text-xs text-muted-foreground">Juros</p><p className="mt-1 font-bold">{formatMZN(plano.totalJuros)}</p></Card>
                <Card className="p-3"><p className="text-xs text-muted-foreground">Total</p><p className="mt-1 font-bold text-primary">{formatMZN(plano.totalPagar)}</p></Card>
                <Card className="p-3"><p className="text-xs text-muted-foreground">TAN / TAEG</p><p className="mt-1 font-bold">{plano.tan.mul(100).toFixed(2)}% / {plano.taeg.toFixed(2)}%</p></Card>
              </div>
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card"><tr className="border-b text-left"><th className="p-2">N.º</th><th className="p-2">Vencimento</th><th className="p-2 text-right">Capital</th><th className="p-2 text-right">Juros</th><th className="p-2 text-right">Total</th></tr></thead>
                  <tbody>{plano.prestacoes.map((p) => (
                    <tr key={p.numero} className="border-b border-border/60"><td className="p-2">{p.numero}</td><td className="p-2">{p.dataVencimento.toLocaleDateString('pt-MZ')}</td><td className="p-2 text-right">{formatMZN(p.capital)}</td><td className="p-2 text-right">{formatMZN(p.juros)}</td><td className="p-2 text-right font-semibold">{formatMZN(p.total)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
