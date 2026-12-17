// Conversa de um pedido de suporte: mensagens e caixa de resposta.
// Usada na área da instituição e no painel Super Admin.
import { useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useMensagensTicket, useResponderTicket, type Ticket } from './api'

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function ConversaTicket({ ticket, ladoSuporte = false }: { ticket: Ticket; ladoSuporte?: boolean }) {
  const { data: mensagens = [], isLoading, error } = useMensagensTicket(ticket.id)
  const responder = useResponderTicket()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')

  async function enviar() {
    setErro('')
    try {
      await responder.mutateAsync({ ticketId: ticket.id, texto })
      setTexto('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar a mensagem.')
    }
  }

  return (
    <div className="space-y-3">
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      <div className="space-y-2">
        {mensagens.map((m) => {
          const minha = m.do_suporte === ladoSuporte
          return (
            <div key={m.id} className={cn('flex', minha ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[85%] rounded-lg border px-3 py-2 text-sm', m.do_suporte ? 'border-primary/30 bg-primary-soft/60' : 'border-border bg-card')}>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">
                  {m.do_suporte ? 'Suporte Phakiti' : m.autor_nome ?? 'Utilizador'} · {dataHora(m.criado_em)}
                </p>
                <p className="whitespace-pre-wrap">{m.texto}</p>
              </div>
            </div>
          )
        })}
      </div>
      {ticket.estado === 'fechado' ? (
        <p className="text-sm text-muted-foreground">Pedido fechado. {ladoSuporte ? '' : 'Se precisar, abra um novo pedido.'}</p>
      ) : (
        <div className="space-y-2">
          <textarea
            className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder={ladoSuporte ? 'Resposta ao cliente…' : 'Escreva a sua mensagem…'}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {erro && <p className="text-sm text-destructive">{erro}</p>}
          <Button size="sm" disabled={responder.isPending || texto.trim().length < 2} onClick={() => void enviar()}>
            <Send size={14} /> {responder.isPending ? 'A enviar…' : 'Enviar'}
          </Button>
        </div>
      )}
    </div>
  )
}
