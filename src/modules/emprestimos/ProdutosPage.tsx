import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useProdutos, useGuardarProduto } from './api'
import type { MetodoAmortizacao, PeriodicidadePrestacao } from './tipos'
import { formatMZN, parseMZN } from '@/lib/money'

export default function ProdutosPage() {
  const { data: produtos = [], isLoading } = useProdutos()
  const guardar = useGuardarProduto()
  const [mostrar, setMostrar] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [nome, setNome] = useState('')
  const [taxa, setTaxa] = useState('5')
  const [minimo, setMinimo] = useState('1000')
  const [maximo, setMaximo] = useState('50000')
  const [prazoMin, setPrazoMin] = useState('1')
  const [prazoMax, setPrazoMax] = useState('12')
  const [metodo, setMetodo] = useState<MetodoAmortizacao>('flat')
  const [periodicidade, setPeriodicidade] = useState<PeriodicidadePrestacao>('mensal')
  const [garantia, setGarantia] = useState(false)
  const [erro, setErro] = useState('')

  async function criar() {
    setErro('')
    try {
      await guardar.mutateAsync({
        codigo: codigo.trim().toUpperCase(),
        nome: nome.trim(),
        descricao: null,
        activo: 'activo',
        metodo_amortizacao: metodo,
        periodicidade,
        taxa_mensal: String(parseMZN(taxa).div(100).toFixed(6)),
        prazo_min: Number(prazoMin),
        prazo_max: Number(prazoMax),
        montante_min: parseMZN(minimo).toFixed(2),
        montante_max: parseMZN(maximo).toFixed(2),
        exige_garantia: garantia,
      })
      setMostrar(false)
      setCodigo('')
      setNome('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível guardar o produto.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Produtos de crédito</h1>
          <p className="text-sm text-muted-foreground">Configure taxas, prazos e garantias.</p>
        </div>
        <Button onClick={() => setMostrar(true)}><Plus size={16} /> Novo produto</Button>
      </div>

      {mostrar && (
        <Card className="grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-3">
          <div><Label>Código</Label><Input value={codigo} onChange={(e) => setCodigo(e.target.value)} /></div>
          <div><Label>Nome</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div><Label>Taxa mensal (%)</Label><Input value={taxa} onChange={(e) => setTaxa(e.target.value)} /></div>
          <div><Label>Mínimo (MT)</Label><Input value={minimo} onChange={(e) => setMinimo(e.target.value)} /></div>
          <div><Label>Máximo (MT)</Label><Input value={maximo} onChange={(e) => setMaximo(e.target.value)} /></div>
          <div><Label>Método</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoAmortizacao)}>
              <option value="flat">Flat</option><option value="saldo_devedor">Saldo devedor</option><option value="price">Price</option>
            </select>
          </div>
          <div><Label>Periodicidade</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={periodicidade} onChange={(e) => setPeriodicidade(e.target.value as PeriodicidadePrestacao)}>
              <option value="semanal">Semanal</option><option value="quinzenal">Quinzenal</option><option value="mensal">Mensal</option><option value="unico">Único</option>
            </select>
          </div>
          <div><Label>Prazo mínimo</Label><Input type="number" min="1" value={prazoMin} onChange={(e) => setPrazoMin(e.target.value)} /></div>
          <div><Label>Prazo máximo</Label><Input type="number" min="1" value={prazoMax} onChange={(e) => setPrazoMax(e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={garantia} onChange={(e) => setGarantia(e.target.checked)} /> Exige garantia</label>
          {erro && <p className="text-sm text-destructive md:col-span-2">{erro}</p>}
          <div className="flex gap-2 md:col-span-3">
            <Button onClick={() => void criar()} disabled={guardar.isPending || !codigo.trim() || !nome.trim()}>
              {guardar.isPending ? 'A guardar…' : 'Guardar'}
            </Button>
            <Button variant="outline" onClick={() => setMostrar(false)}>Cancelar</Button>
          </div>
        </Card>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {produtos.map((p) => (
          <Card key={p.id} className="p-4">
            <div className="flex justify-between gap-3"><p className="font-semibold">{p.nome}</p><span className="text-xs font-mono text-muted-foreground">{p.codigo}</span></div>
            <p className="mt-2 text-sm text-muted-foreground">
              {formatMZN(parseMZN(String(p.montante_min)))} — {formatMZN(parseMZN(String(p.montante_max)))}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {(Number(p.taxa_mensal) * 100).toFixed(2).replace('.', ',')}% ao mês · {p.prazo_min}–{p.prazo_max} prestações · {p.exige_garantia ? 'Garantia exigida' : 'Sem garantia'}
            </p>
          </Card>
        ))}
      </div>
    </div>
  )
}
