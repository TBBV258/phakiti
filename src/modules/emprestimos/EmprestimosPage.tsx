import { Link } from 'react-router-dom'
import { CreditCard, Plus, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/modules/auth/contexto'
import { formatMZN, Decimal } from '@/lib/money'
import { useEmprestimos } from './api'
import { NOMES_ESTADO_EMPRESTIMO } from './tipos'
import { jurosPrevistos } from './situacao'

export default function EmprestimosPage() {
  const { tem } = useAuth()
  const { data: emprestimos = [], isLoading, error } = useEmprestimos()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Empréstimos</h1>
          <p className="text-sm text-muted-foreground">Pedidos, análise, aprovações e desembolsos.</p>
        </div>
        <div className="flex gap-2">
          {tem('emprestimos.editar') && (
            <Link to="/app/emprestimos/produtos">
              <Button variant="outline"><Settings2 size={16} /> Produtos</Button>
            </Link>
          )}
          {tem('emprestimos.criar') && (
            <Link to="/app/emprestimos/simulador">
              <Button><Plus size={16} /> Novo pedido</Button>
            </Link>
          )}
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {emprestimos.map((e) => (
          <Link key={e.id} to={`/app/emprestimos/${e.id}`}>
            <Card className="h-full p-4 transition-colors hover:border-primary/50">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                  <CreditCard size={19} />
                </span>
                <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold">
                  {NOMES_ESTADO_EMPRESTIMO[e.estado]}
                </span>
              </div>
              <p className="mt-4 font-semibold">{e.cliente?.nome ?? e.grupo?.nome ?? 'Destinatário por definir'}</p>
              <p className="mt-1 text-sm text-muted-foreground">{e.produto?.nome ?? 'Produto'}</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Capital</p>
                  <p className="font-mono text-lg font-bold text-primary">{formatMZN(new Decimal(String(e.valor_principal)))}</p>
                </div>
                {e.estado !== 'rejeitado' && e.estado !== 'cancelado' && (
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Ganho (juros)</p>
                    <p className="font-mono text-sm font-semibold">{formatMZN(jurosPrevistos(e))}</p>
                  </div>
                )}
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {!isLoading && emprestimos.length === 0 && (
        <Card className="p-10 text-center">
          <p className="font-semibold">Ainda não existem empréstimos</p>
          <p className="mt-1 text-sm text-muted-foreground">Crie um produto e simule o primeiro pedido.</p>
        </Card>
      )}
    </div>
  )
}
