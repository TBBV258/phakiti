// Cartão com o atraso e a classe de risco de um empréstimo (detalhe do empréstimo)
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { formatMZN } from '@/lib/money'
import { cn } from '@/lib/utils'
import { useAuth } from '@/modules/auth/contexto'
import { useSituacaoCredito } from './api'
import { CORES_CLASSE_RISCO, NOMES_CLASSE_RISCO } from './tipos'

export default function SituacaoAtraso({ emprestimoId }: { emprestimoId: string }) {
  const { tem } = useAuth()
  const { data: s } = useSituacaoCredito(emprestimoId)
  if (!s) return null
  const emAtraso = s.dias_atraso > 0

  return (
    <Card className={cn('flex flex-wrap items-center justify-between gap-3 p-4', emAtraso && 'border-destructive/40')}>
      <div className="flex items-center gap-3">
        {emAtraso ? <AlertTriangle size={20} className="text-destructive" /> : <CheckCircle2 size={20} className="text-primary" />}
        <div>
          <p className="font-semibold">
            {emAtraso
              ? `${s.dias_atraso} ${s.dias_atraso === 1 ? 'dia' : 'dias'} em atraso · ${formatMZN(s.valor_em_atraso)} por pagar`
              : 'Sem atraso'}
          </p>
          <p className="text-xs text-muted-foreground">
            {emAtraso && `${s.prestacoes_em_atraso} prestação(ões) vencida(s)`}
            {emAtraso && Number(s.mora_em_divida) > 0 && ` · mora ${formatMZN(s.mora_em_divida)}`}
            {s.proximo_vencimento && `${emAtraso ? ' · ' : ''}próxima prestação a ${new Date(`${s.proximo_vencimento}T00:00:00`).toLocaleDateString('pt-MZ')}`}
            {' · '}actualizado a {new Date(s.actualizado_em).toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'short' })}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', CORES_CLASSE_RISCO[s.classe_risco])}>
          {NOMES_CLASSE_RISCO[s.classe_risco]}
        </span>
        {emAtraso && tem('cobrancas.ler') && (
          <Link to="/app/cobranca" className="text-sm font-semibold text-primary hover:underline">Ver cobrança</Link>
        )}
      </div>
    </Card>
  )
}
