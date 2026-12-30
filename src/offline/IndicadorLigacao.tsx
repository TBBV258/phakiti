// Estado da ligação e envios pendentes (cabeçalho da app)
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CloudOff, CloudUpload, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useAuth } from '@/modules/auth/contexto'
import { descartar, sincronizar, voltarATentar } from './fila'
import { horasToleranciaOffline } from './tolerancia'
import { useFilaOffline, useLigado } from './useOffline'

const quando = (ms: number) => new Date(ms).toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'short' })

export function IndicadorLigacao() {
  const ligado = useLigado()
  const qc = useQueryClient()
  const { sessao, instituicao, offline, validadoEm } = useAuth()
  const { ops, emCurso } = useFilaOffline(sessao?.user.id)
  const [aberto, setAberto] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const comErro = ops.filter((o) => o.estado === 'erro').length

  // nada a mostrar: com ligação e sem envios pendentes
  // (com o painel aberto fica visível, para se ver o resultado de "Enviar agora")
  if (ligado && !offline && ops.length === 0 && !aberto) return null

  async function enviar() {
    if (!sessao) return
    setMensagem('')
    const r = await sincronizar(sessao.user.id)
    if (r.enviadas > 0) {
      void qc.invalidateQueries({ queryKey: ['clientes'] })
      void qc.invalidateQueries({ queryKey: ['pagamentos'] })
      void qc.invalidateQueries({ queryKey: ['emprestimos'] })
    }
    setMensagem(
      r.enviadas || r.recusadas
        ? `${r.enviadas} enviada(s)${r.recusadas ? `, ${r.recusadas} recusada(s) pelo servidor` : ''}.`
        : navigator.onLine
          ? 'Nada enviado.'
          : 'Continua sem ligação.',
    )
  }

  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium',
            !ligado ? 'border-warning/50 bg-warning/10 text-warning' : comErro ? 'border-destructive/50 bg-destructive/10 text-destructive' : 'border-border bg-card text-muted-foreground',
          )}
          aria-label="Estado da ligação e envios pendentes"
        >
          {ligado ? <CloudUpload size={15} /> : <WifiOff size={15} />}
          <span className="hidden sm:inline">{ligado ? 'Por enviar' : 'Sem ligação'}</span>
          {ops.length > 0 && <span className="rounded-full bg-current/15 px-1.5 tabular-nums">{ops.length}</span>}
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetTitle className="flex items-center gap-2">
          {ligado ? <Wifi size={18} className="text-primary" /> : <CloudOff size={18} className="text-warning" />}
          {ligado ? 'Com ligação' : 'Sem ligação'}
        </SheetTitle>
        <div className="mt-4 space-y-4 text-sm">
          {!ligado && (
            <p className="text-muted-foreground">
              Pode consultar o que já abriu neste dispositivo, criar ou editar clientes e registar pagamentos com
              comprovativo. Aprovar, confirmar pagamentos e renegociar exigem ligação.
            </p>
          )}
          {validadoEm && (
            <p className="text-xs text-muted-foreground">
              Conta e licença validadas no servidor em {quando(validadoEm)}. Sem ligação, a app funciona até{' '}
              {horasToleranciaOffline(instituicao)} horas depois dessa validação.
            </p>
          )}

          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Por enviar ({ops.length})</h3>
            <Button size="sm" disabled={!ligado || emCurso || ops.length === 0} onClick={() => void enviar()}>
              <RefreshCw size={14} className={cn('mr-1', emCurso && 'animate-spin')} />
              {emCurso ? 'A enviar…' : 'Enviar agora'}
            </Button>
          </div>
          {mensagem && <p className="text-xs text-muted-foreground">{mensagem}</p>}
          {ops.length === 0 && <p className="text-muted-foreground">Nada por enviar.</p>}
          <ul className="space-y-2">
            {ops.map((o) => (
              <li key={o.id} className={cn('rounded-md border p-3', o.estado === 'erro' ? 'border-destructive/40' : 'border-border')}>
                <p className="font-medium">{o.resumo}</p>
                <p className="text-xs text-muted-foreground">
                  Guardado em {quando(o.criadoEm)}
                  {o.ficheiro ? ' · com comprovativo' : ''}
                </p>
                {o.estado === 'erro' && (
                  <>
                    <p className="mt-1 text-xs text-destructive">Recusado pelo servidor: {o.erro}</p>
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => void voltarATentar(o.id)}>Tentar de novo</Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (window.confirm('Descartar esta operação? Não será enviada.')) void descartar(o.id)
                        }}
                      >
                        <Trash2 size={14} className="mr-1" />Descartar
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Reenviar é seguro: cada operação tem um identificador único e o servidor regista-a uma só vez.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  )
}
