import { useState } from 'react'
import { Pencil, Power } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useProdutos, useGuardarProduto } from './api'
import type { MetodoAmortizacao, PeriodicidadePrestacao, ProdutoCredito } from './tipos'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'

interface Formulario {
  id?: string
  codigo: string
  nome: string
  descricao: string
  taxa: string
  minimo: string
  maximo: string
  prazoMin: string
  prazoMax: string
  metodo: MetodoAmortizacao
  periodicidade: PeriodicidadePrestacao
  garantia: boolean
  activo: boolean
}

const METODOS: Record<MetodoAmortizacao, string> = { flat: 'Flat', saldo_devedor: 'Saldo devedor', price: 'Price' }

/** Explicação curta de cada método, mostrada no formulário. */
const EXPLICACAO_METODO: Record<MetodoAmortizacao, string> = {
  flat:
    'Os juros são calculados sempre sobre o valor inicial do empréstimo. A prestação é igual do início ao fim. É o mais simples, mas o custo total de juros é o mais alto.',
  saldo_devedor:
    'O capital é pago em partes iguais e os juros são calculados sobre o que ainda falta pagar. A prestação começa mais alta e vai diminuindo.',
  price:
    'Prestação fixa (sistema francês). No início paga-se mais juros e menos capital; no fim, o contrário. Os juros incidem sobre o saldo em dívida.',
}
const PERIODICIDADES: Record<PeriodicidadePrestacao, string> = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
  unico: 'Único',
}

/** Taxa guardada como fracção (0,05) → texto em percentagem para o formulário ("5"). */
function taxaParaPercentagem(taxa: string | number): string {
  return new Decimal(taxa).mul(100).toDecimalPlaces(4).toString().replace('.', ',')
}

function produtoParaFormulario(p: ProdutoCredito): Formulario {
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    descricao: p.descricao ?? '',
    taxa: taxaParaPercentagem(p.taxa_mensal),
    minimo: new Decimal(p.montante_min).toFixed(2).replace('.', ','),
    maximo: new Decimal(p.montante_max).toFixed(2).replace('.', ','),
    prazoMin: String(p.prazo_min),
    prazoMax: String(p.prazo_max),
    metodo: p.metodo_amortizacao,
    periodicidade: p.periodicidade,
    garantia: p.exige_garantia,
    activo: p.activo === 'activo',
  }
}

/** Devolve a mensagem de erro, ou null se o formulário estiver válido. */
function validar(f: Formulario): string | null {
  if (!f.codigo.trim()) return 'Indique o código do produto.'
  if (f.nome.trim().length < 2) return 'O nome deve ter pelo menos 2 caracteres.'
  let taxa: Decimal, minimo: Decimal, maximo: Decimal
  try {
    taxa = parseMZN(f.taxa)
    minimo = parseMZN(f.minimo)
    maximo = parseMZN(f.maximo)
  } catch {
    return 'Verifique a taxa e os montantes (use apenas números).'
  }
  if (taxa.isNegative()) return 'A taxa não pode ser negativa.'
  if (minimo.isNegative()) return 'O montante mínimo não pode ser negativo.'
  if (maximo.lt(minimo)) return 'O montante máximo deve ser maior ou igual ao mínimo.'
  const pMin = Number(f.prazoMin)
  const pMax = Number(f.prazoMax)
  if (!Number.isInteger(pMin) || pMin < 1) return 'O prazo mínimo deve ser um número inteiro ≥ 1.'
  if (!Number.isInteger(pMax) || pMax < pMin) return 'O prazo máximo deve ser maior ou igual ao mínimo.'
  return null
}

export default function ProdutosPage() {
  const { data: produtos = [], isLoading, error: erroLista } = useProdutos()
  const guardar = useGuardarProduto()
  const [form, setForm] = useState<Formulario | null>(null)
  const [erro, setErro] = useState('')
  const [aAlternar, setAAlternar] = useState<string | null>(null)

  function alterar<K extends keyof Formulario>(campo: K, valor: Formulario[K]) {
    setForm((f) => (f ? { ...f, [campo]: valor } : f))
  }

  function abrir(f: Formulario) {
    setErro('')
    setForm(f)
  }

  async function submeter() {
    if (!form) return
    if (!form.id) {
      setErro('Seleccione um produto predefinido para editar.')
      return
    }
    const problema = validar(form)
    if (problema) {
      setErro(problema)
      return
    }
    setErro('')
    try {
      await guardar.mutateAsync({
        id: form.id,
        codigo: form.codigo.trim().toUpperCase(),
        nome: form.nome.trim(),
        descricao: form.descricao.trim() || null,
        activo: form.activo ? 'activo' : 'inactivo',
        metodo_amortizacao: form.metodo,
        periodicidade: form.periodicidade,
        taxa_mensal: parseMZN(form.taxa).div(100).toFixed(6),
        prazo_min: Number(form.prazoMin),
        prazo_max: Number(form.prazoMax),
        montante_min: parseMZN(form.minimo).toFixed(2),
        montante_max: parseMZN(form.maximo).toFixed(2),
        exige_garantia: form.garantia,
      })
      setForm(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível guardar o produto.')
    }
  }

  async function alternarEstado(p: ProdutoCredito) {
    setAAlternar(p.id)
    try {
      await guardar.mutateAsync({
        id: p.id,
        codigo: p.codigo,
        nome: p.nome,
        descricao: p.descricao,
        activo: p.activo === 'activo' ? 'inactivo' : 'activo',
        metodo_amortizacao: p.metodo_amortizacao,
        periodicidade: p.periodicidade,
        taxa_mensal: new Decimal(p.taxa_mensal).toFixed(6),
        prazo_min: p.prazo_min,
        prazo_max: p.prazo_max,
        montante_min: new Decimal(p.montante_min).toFixed(2),
        montante_max: new Decimal(p.montante_max).toFixed(2),
        exige_garantia: p.exige_garantia,
      })
    } finally {
      setAAlternar(null)
    }
  }

  const seleccao = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Produtos de crédito</h1>
          <p className="text-sm text-muted-foreground">Configure taxas, prazos e garantias. Produtos inactivos deixam de aparecer no simulador.</p>
        </div>
        <p className="text-sm text-muted-foreground">Produtos predefinidos da Phakiti</p>
      </div>

      {form && (
        <Card className="grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-3">
          <p className="font-semibold md:col-span-2 lg:col-span-3">{form.id ? `Editar produto ${form.codigo}` : 'Novo produto'}</p>
          <div><Label>Código</Label><Input value={form.codigo} onChange={(e) => alterar('codigo', e.target.value)} /></div>
          <div className="lg:col-span-2"><Label>Nome</Label><Input value={form.nome} onChange={(e) => alterar('nome', e.target.value)} /></div>
          <div className="md:col-span-2 lg:col-span-3"><Label>Descrição (opcional)</Label><Input value={form.descricao} onChange={(e) => alterar('descricao', e.target.value)} /></div>
          <div><Label>Taxa mensal (%)</Label><Input inputMode="decimal" value={form.taxa} onChange={(e) => alterar('taxa', e.target.value)} /></div>
          <div><Label>Mínimo (MT)</Label><Input inputMode="decimal" value={form.minimo} onChange={(e) => alterar('minimo', e.target.value)} /></div>
          <div><Label>Máximo (MT)</Label><Input inputMode="decimal" value={form.maximo} onChange={(e) => alterar('maximo', e.target.value)} /></div>
          <div><Label>Método</Label>
            <select className={seleccao} value={form.metodo} onChange={(e) => alterar('metodo', e.target.value as MetodoAmortizacao)}>
              {Object.entries(METODOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{EXPLICACAO_METODO[form.metodo]}</p>
          </div>
          <div><Label>Periodicidade</Label>
            <select className={seleccao} value={form.periodicidade} onChange={(e) => alterar('periodicidade', e.target.value as PeriodicidadePrestacao)}>
              {Object.entries(PERIODICIDADES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Prazo mín.</Label><Input type="number" min="1" value={form.prazoMin} onChange={(e) => alterar('prazoMin', e.target.value)} /></div>
            <div><Label>Prazo máx.</Label><Input type="number" min="1" value={form.prazoMax} onChange={(e) => alterar('prazoMax', e.target.value)} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.garantia} onChange={(e) => alterar('garantia', e.target.checked)} /> Exige garantia</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.activo} onChange={(e) => alterar('activo', e.target.checked)} /> Produto activo</label>
          {form.id && (
            <p className="text-xs text-muted-foreground md:col-span-2 lg:col-span-3">
              As alterações aplicam-se a novos pedidos. Os empréstimos já registados mantêm as condições com que foram criados.
            </p>
          )}
          {erro && <p className="text-sm text-destructive md:col-span-2 lg:col-span-3">{erro}</p>}
          <div className="flex gap-2 md:col-span-2 lg:col-span-3">
            <Button onClick={() => void submeter()} disabled={guardar.isPending}>
              {guardar.isPending ? 'A guardar…' : 'Guardar'}
            </Button>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
          </div>
        </Card>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {erroLista && <p className="text-sm text-destructive">{erroLista.message}</p>}
      {!isLoading && !erroLista && produtos.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Os produtos predefinidos ainda não foram inicializados para esta instituição.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {produtos.map((p) => {
          const inactivo = p.activo !== 'activo'
          return (
            <Card key={p.id} className={`p-4 ${inactivo ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{p.nome}</p>
                  <p className="text-xs font-mono text-muted-foreground">
                    {p.codigo}{inactivo && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 font-sans">Inactivo</span>}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" aria-label={`Editar ${p.nome}`} onClick={() => abrir(produtoParaFormulario(p))}>
                    <Pencil size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={inactivo ? `Activar ${p.nome}` : `Desactivar ${p.nome}`}
                    title={inactivo ? 'Activar' : 'Desactivar'}
                    disabled={aAlternar === p.id}
                    onClick={() => void alternarEstado(p)}
                  >
                    <Power size={14} />
                  </Button>
                </div>
              </div>
              {p.descricao && <p className="mt-2 text-sm">{p.descricao}</p>}
              <p className="mt-2 text-sm text-muted-foreground">
                {formatMZN(new Decimal(p.montante_min))} — {formatMZN(new Decimal(p.montante_max))}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {taxaParaPercentagem(p.taxa_mensal)}% ao mês · {METODOS[p.metodo_amortizacao]} · {PERIODICIDADES[p.periodicidade]} · {p.prazo_min}–{p.prazo_max} prestações · {p.exige_garantia ? 'Garantia exigida' : 'Sem garantia'}
              </p>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
