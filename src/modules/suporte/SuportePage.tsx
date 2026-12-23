// Suporte Phakiti (lado da instituição): abrir pedidos e acompanhar as respostas.
import { useState } from 'react'
import { ChevronDown, ChevronUp, LifeBuoy, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CabecalhoPagina, CampoSelect, CampoTextoLongo } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { cn } from '@/lib/utils'
import {
  CORES_ESTADO_TICKET,
  NOMES_CATEGORIA_TICKET,
  NOMES_ESTADO_TICKET,
  NOMES_PRIORIDADE,
  useAbrirTicket,
  useDefinirEstadoTicket,
  useTickets,
  type CategoriaTicket,
  type PrioridadeTicket,
  type Ticket,
} from './api'
import { ConversaTicket } from './Conversa'
import { formatarData as data } from '@/lib/formatos'

function NovoTicket({ aoFechar }: { aoFechar: () => void }) {
  const abrir = useAbrirTicket()
  const [assunto, setAssunto] = useState('')
  const [categoria, setCategoria] = useState<CategoriaTicket>('tecnico')
  const [prioridade, setPrioridade] = useState<PrioridadeTicket>('normal')
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')

  async function submeter(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    try {
      await abrir.mutateAsync({ assunto, categoria, prioridade, texto })
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível abrir o pedido.')
    }
  }

  return (
    <Card className="space-y-4 p-4">
      <form className="space-y-4" onSubmit={(e) => void submeter(e)}>
        <div>
          <Label htmlFor="tk-assunto">Assunto</Label>
          <Input id="tk-assunto" value={assunto} onChange={(e) => setAssunto(e.target.value)} placeholder="Ex.: não consigo registar o novo telemóvel" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelect id="tk-cat" label="Tipo" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaTicket)} opcoes={NOMES_CATEGORIA_TICKET} />
          <CampoSelect id="tk-pri" label="Prioridade" value={prioridade} onChange={(e) => setPrioridade(e.target.value as PrioridadeTicket)} opcoes={NOMES_PRIORIDADE} />
        </div>
        <CampoTextoLongo
          id="tk-texto"
          label="Descrição"
          rows={5}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          ajuda="Diga o que estava a fazer, o que esperava e a mensagem de erro que apareceu. Não escreva dados pessoais de clientes."
        />
        {erro && <Alerta>{erro}</Alerta>}
        <div className="flex gap-2">
          <Button type="submit" disabled={abrir.isPending}>{abrir.isPending ? 'A enviar…' : 'Enviar pedido'}</Button>
          <Button type="button" variant="outline" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Card>
  )
}

function LinhaTicket({ t, aberto, alternar }: { t: Ticket; aberto: boolean; alternar: () => void }) {
  const definir = useDefinirEstadoTicket()
  return (
    <Card className="overflow-hidden p-0">
      <button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left" onClick={alternar}>
        <div className="min-w-0">
          <p className="font-medium">#{t.numero} · {t.assunto}</p>
          <p className="text-xs text-muted-foreground">
            {NOMES_CATEGORIA_TICKET[t.categoria]} · prioridade {NOMES_PRIORIDADE[t.prioridade].toLowerCase()} · aberto em {data(t.criado_em)} · actualizado em {data(t.actualizado_em)}
          </p>
        </div>
        <span className="flex items-center gap-2">
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO_TICKET[t.estado])}>{NOMES_ESTADO_TICKET[t.estado]}</span>
          {aberto ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>
      {aberto && (
        <div className="space-y-3 border-t border-border bg-muted/30 p-4">
          <ConversaTicket ticket={t} />
          {t.estado !== 'fechado' && (
            <Button size="sm" variant="ghost" disabled={definir.isPending} onClick={() => definir.mutate({ ticketId: t.id, estado: 'fechado' })}>
              Fechar pedido (problema resolvido)
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}

export default function SuportePage() {
  const { data: tickets = [], isLoading, error } = useTickets()
  const [novo, setNovo] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null)

  return (
    <div className="max-w-4xl space-y-6">
      <CabecalhoPagina titulo="Suporte Phakiti" descricao="Peça ajuda à equipa Phakiti e acompanhe as respostas.">
        {!novo && (
          <Button onClick={() => setNovo(true)}>
            <Plus size={16} /> Novo pedido
          </Button>
        )}
      </CabecalhoPagina>

      {novo && <NovoTicket aoFechar={() => setNovo(false)} />}
      {error && <Alerta>{error.message}</Alerta>}
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}

      <div className="space-y-3">
        {tickets.map((t) => (
          <LinhaTicket key={t.id} t={t} aberto={aberto === t.id} alternar={() => setAberto((a) => (a === t.id ? null : t.id))} />
        ))}
        {!isLoading && tickets.length === 0 && !novo && (
          <Card className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
            <LifeBuoy size={28} />
            Ainda não abriu nenhum pedido de suporte.
          </Card>
        )}
      </div>
    </div>
  )
}
