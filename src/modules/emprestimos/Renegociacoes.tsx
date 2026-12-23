// Renegociações de um empréstimo activo: propor, decidir e histórico.
// O servidor aplica a renegociação aprovada ao plano (as prestações em aberto
// ficam "Substituídas" e entram as novas).
import { useState } from 'react'
import { CheckCircle2, Handshake, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/modules/auth/contexto'
import { Decimal, formatMZN, parseMZN } from '@/lib/money'
import { cn } from '@/lib/utils'
import { useDecidirRenegociacao, useProporRenegociacao, useRenegociacoes } from './api'
import { hojeIso } from './situacao'
import {
  DESCRICAO_TIPO_RENEGOCIACAO,
  NOMES_ESTADO_RENEGOCIACAO,
  NOMES_TIPO_RENEGOCIACAO,
  type Emprestimo,
  type Renegociacao,
  type TipoRenegociacao,
} from './tipos'
import { formatarData as data, formatarPercentagem as percentagem } from '@/lib/formatos'

const CORES_ESTADO: Record<Renegociacao['estado'], string> = {
  proposta: 'bg-dourado/20 text-foreground',
  aprovada: 'bg-primary-soft text-primary-soft-foreground',
  rejeitada: 'bg-destructive/15 text-destructive',
}

function resumoCondicoes(r: Renegociacao): string {
  const partes: string[] = []
  if (r.nova_data_primeiro_vencimento) partes.push(`próxima prestação a ${data(r.nova_data_primeiro_vencimento)}`)
  if (r.novo_prazo_prestacoes) partes.push(`${r.novo_prazo_prestacoes} prestações`)
  if (r.nova_taxa_mensal) partes.push(`taxa ${percentagem(r.nova_taxa_mensal)} ao mês`)
  if (r.valor_perdoado) partes.push(`perdão de ${formatMZN(r.valor_perdoado)}`)
  return partes.join(' · ')
}

function FormularioProposta({ emprestimo, emDivida, aoFechar }: { emprestimo: Emprestimo; emDivida: Decimal; aoFechar: () => void }) {
  const propor = useProporRenegociacao(emprestimo.id)
  const [id] = useState(() => crypto.randomUUID())
  const [tipo, setTipo] = useState<TipoRenegociacao>('prorrogacao')
  const [motivo, setMotivo] = useState('')
  const [novaData, setNovaData] = useState('')
  const [prazo, setPrazo] = useState('')
  const [taxa, setTaxa] = useState(() => new Decimal(emprestimo.taxa_mensal).mul(100).toString().replace('.', ','))
  const [perdao, setPerdao] = useState('')
  const [erro, setErro] = useState('')

  async function enviar() {
    setErro('')
    try {
      const prazoNum = prazo.trim() ? Number(prazo) : null
      let taxaFraccao: string | null = null
      if (tipo === 'reestruturacao') {
        const t = parseMZN(taxa)
        if (t.isNaN() || t.lt(0) || t.gt(100)) throw new Error('Taxa de juro inválida.')
        taxaFraccao = t.div(100).toDecimalPlaces(6).toString()
      }
      let valorPerdoado: string | null = null
      if (tipo === 'perdao_parcial') {
        const v = parseMZN(perdao)
        if (v.isNaN() || v.lte(0)) throw new Error('Indique o valor a perdoar.')
        valorPerdoado = v.toDecimalPlaces(2).toFixed(2)
      }
      await propor.mutateAsync({
        id,
        tipo,
        observacoes: motivo.trim(),
        novaData: ['prorrogacao', 'reescalonamento', 'reestruturacao'].includes(tipo) && novaData ? novaData : null,
        novoPrazo: ['reescalonamento', 'reestruturacao'].includes(tipo) ? prazoNum : null,
        novaTaxa: taxaFraccao,
        valorPerdoado,
      })
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível guardar a proposta.')
    }
  }

  return (
    <div className="mt-4 grid gap-3 rounded-md border border-border p-4">
      <div>
        <Label>Tipo de renegociação</Label>
        <select
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoRenegociacao)}
        >
          {(Object.keys(NOMES_TIPO_RENEGOCIACAO) as TipoRenegociacao[]).map((t) => (
            <option key={t} value={t}>{NOMES_TIPO_RENEGOCIACAO[t]}</option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">{DESCRICAO_TIPO_RENEGOCIACAO[tipo]}</p>
      </div>

      {tipo === 'prorrogacao' && (
        <div>
          <Label>Nova data da próxima prestação</Label>
          <Input type="date" min={hojeIso()} value={novaData} onChange={(e) => setNovaData(e.target.value)} />
          <p className="mt-1 text-xs text-muted-foreground">As prestações seguintes são adiadas o mesmo número de dias.</p>
        </div>
      )}

      {(tipo === 'reescalonamento' || tipo === 'reestruturacao') && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label>Novo n.º de prestações</Label>
            <Input type="number" min={1} max={120} value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </div>
          {tipo === 'reestruturacao' && (
            <div>
              <Label>Nova taxa mensal (%)</Label>
              <Input inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} />
            </div>
          )}
          <div>
            <Label>1.ª prestação do novo plano (opcional)</Label>
            <Input type="date" min={hojeIso()} value={novaData} onChange={(e) => setNovaData(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-3">
            O novo plano é calculado sobre o capital em dívida mais os juros e a mora já vencidos e não pagos.
            {/* TODO(confirmar): capitalização de juros e mora vencidos */}
          </p>
        </div>
      )}

      {tipo === 'perdao_parcial' && (
        <div>
          <Label>Valor a perdoar (MT)</Label>
          <Input inputMode="decimal" value={perdao} onChange={(e) => setPerdao(e.target.value)} placeholder="0,00" />
          <p className="mt-1 text-xs text-muted-foreground">Em dívida: {formatMZN(emDivida)}</p>
        </div>
      )}

      {tipo === 'abate' && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          O abate retira o crédito da carteira activa e deixa de aceitar pagamentos. Precisa de aprovação de quem tem a
          permissão de abates (administrador ou contabilista).
        </p>
      )}

      <div>
        <Label>Motivo (obrigatório)</Label>
        <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: perda de rendimento do cliente após a época chuvosa" />
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void enviar()} disabled={propor.isPending || !motivo.trim()}>
          {propor.isPending ? 'A enviar…' : 'Enviar para aprovação'}
        </Button>
        <Button size="sm" variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </div>
  )
}

function Decisao({ renegociacao, emprestimoId }: { renegociacao: Renegociacao; emprestimoId: string }) {
  const decidir = useDecidirRenegociacao(emprestimoId)
  const [observacoes, setObservacoes] = useState('')
  const [erro, setErro] = useState('')

  async function aplicar(decisao: 'aprovada' | 'rejeitada') {
    setErro('')
    try {
      await decidir.mutateAsync({ id: renegociacao.id, decisao, observacoes: observacoes.trim() })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível guardar a decisão.')
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      <Label>Observações da decisão {`(obrigatório para rejeitar)`}</Label>
      <Input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void aplicar('aprovada')} disabled={decidir.isPending}>
          <CheckCircle2 size={15} /> Aprovar e aplicar
        </Button>
        <Button size="sm" variant="destructive" onClick={() => void aplicar('rejeitada')} disabled={decidir.isPending || !observacoes.trim()}>
          <XCircle size={15} /> Rejeitar
        </Button>
      </div>
    </div>
  )
}

export default function Renegociacoes({ emprestimo, emDivida }: { emprestimo: Emprestimo; emDivida: Decimal }) {
  const { tem } = useAuth()
  const podeLer = tem('renegociacoes.ler')
  const { data: lista = [], error } = useRenegociacoes(emprestimo.id, podeLer)
  const [aPropor, setAPropor] = useState(false)
  const pendente = lista.some((r) => r.estado === 'proposta')
  const podePropor = emprestimo.estado === 'activo' && tem('renegociacoes.propor') && !pendente && emDivida.gt(0)

  if (!podeLer) return null

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><Handshake size={18} /> Renegociações</h2>
        {podePropor && !aPropor && (
          <Button variant="outline" size="sm" onClick={() => setAPropor(true)}>Propor renegociação</Button>
        )}
      </div>
      {aPropor && <FormularioProposta emprestimo={emprestimo} emDivida={emDivida} aoFechar={() => setAPropor(false)} />}
      {error && <p className="mt-3 text-sm text-destructive">{error.message}</p>}

      <div className="mt-3 space-y-2">
        {lista.map((r) => {
          const permissaoDecidir = r.tipo === 'abate' ? 'abates.aprovar' : 'renegociacoes.aprovar'
          return (
            <div key={r.id} className="rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {NOMES_TIPO_RENEGOCIACAO[r.tipo]}{' '}
                  <span className={cn('ml-1 rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO[r.estado])}>
                    {NOMES_ESTADO_RENEGOCIACAO[r.estado]}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Proposta a {data(r.criado_em)}{r.decidido_em ? ` · decidida a ${data(r.decidido_em)}` : ''}
                </p>
              </div>
              {resumoCondicoes(r) && <p className="mt-1 text-sm">{resumoCondicoes(r)}</p>}
              {r.observacoes && <p className="text-sm text-muted-foreground">Motivo: {r.observacoes}</p>}
              <p className="text-xs text-muted-foreground">
                Em dívida antes: {r.saldo_antes ? formatMZN(r.saldo_antes) : '—'}
                {r.saldo_depois !== null && ` · depois: ${formatMZN(r.saldo_depois)}`}
              </p>
              {r.observacoes_decisao && <p className="text-sm text-muted-foreground">Decisão: {r.observacoes_decisao}</p>}
              {r.estado === 'proposta' && emprestimo.estado === 'activo' && tem(permissaoDecidir) && (
                <Decisao renegociacao={r} emprestimoId={emprestimo.id} />
              )}
            </div>
          )
        })}
        {lista.length === 0 && !aPropor && (
          <p className="text-sm text-muted-foreground">
            {emprestimo.estado === 'activo' ? 'Sem renegociações. Use "Propor renegociação" quando o cliente não conseguir cumprir o plano.' : 'Sem renegociações.'}
          </p>
        )}
      </div>
    </Card>
  )
}
