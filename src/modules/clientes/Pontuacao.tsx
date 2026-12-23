// Pontuação de risco do cliente e histórico de crédito
import { Link } from 'react-router-dom'
import { Gauge } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Etiqueta } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { formatMZN } from '@/lib/money'
import { NOMES_ESTADO_EMPRESTIMO, type EstadoEmprestimo } from '@/modules/emprestimos/tipos'
import { CORES_CLASSE_RISCO, NOMES_CLASSE_RISCO, type ClasseRisco } from '@/modules/cobranca/tipos'
import { useEmprestimosDoCliente, usePontuacaoCliente, type BandaPontuacao } from './api'

const NOMES_BANDA: Record<BandaPontuacao, string> = {
  A: 'Risco baixo',
  B: 'Risco moderado',
  C: 'Risco elevado',
  D: 'Risco muito elevado',
}

const CORES_BANDA: Record<BandaPontuacao, string> = {
  A: 'bg-primary-soft text-primary',
  B: 'bg-dourado/15 text-dourado',
  C: 'bg-warning/15 text-warning',
  D: 'bg-destructive/10 text-destructive',
}

const COR_BARRA: Record<BandaPontuacao, string> = {
  A: 'bg-primary',
  B: 'bg-dourado',
  C: 'bg-warning',
  D: 'bg-destructive',
}

/** Etiqueta compacta "B · 72" para listas */
export function EtiquetaPontuacao({ banda, pontuacao }: { banda: BandaPontuacao; pontuacao: number }) {
  return (
    <Etiqueta className={CORES_BANDA[banda]}>
      {banda} · {pontuacao}
    </Etiqueta>
  )
}

export function PontuacaoRisco({ clienteId, compacto = false }: { clienteId: string; compacto?: boolean }) {
  const { data, isLoading, error } = usePontuacaoCliente(clienteId)

  if (isLoading) return <Skeleton className="h-40 w-full" />
  if (error) return <Alerta>{error.message}</Alerta>
  if (!data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pontuação de risco</CardTitle>
          <CardDescription>
            Disponível depois de aplicar a migração 20261217102616_situacao_imediata_pontuacao.sql no Supabase.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Gauge size={18} className="text-primary" />
          Pontuação de risco
        </CardTitle>
        <CardDescription>
          Calculada a partir do histórico do cliente nesta instituição. É apoio à decisão, não substitui a análise do
          oficial de crédito.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end gap-4">
          <div className="text-4xl font-semibold tabular-nums">{data.pontuacao}</div>
          <div className="pb-1 space-y-1">
            <Etiqueta className={CORES_BANDA[data.banda]}>
              {data.banda} · {NOMES_BANDA[data.banda]}
            </Etiqueta>
            {data.sem_historico && <p className="text-xs text-muted-foreground">Cliente sem histórico de pagamentos.</p>}
          </div>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden" aria-hidden>
          <div className={`h-full ${COR_BARRA[data.banda]}`} style={{ width: `${data.pontuacao}%` }} />
        </div>

        {!compacto && (
          <>
            {data.factores.length > 0 ? (
              <ul className="divide-y text-sm">
                <li className="flex justify-between py-1.5 text-muted-foreground">
                  <span>Base</span>
                  <span className="tabular-nums">70</span>
                </li>
                {data.factores.map((f) => (
                  <li key={f.descricao} className="flex justify-between gap-4 py-1.5">
                    <span>{f.descricao}</span>
                    <span
                      className={`tabular-nums font-medium ${f.pontos < 0 ? 'text-destructive' : 'text-primary'}`}
                    >
                      {f.pontos > 0 ? '+' : ''}
                      {f.pontos}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Sem factores a assinalar: pontuação base.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Faixas: A ≥ 80 · B 60–79 · C 40–59 · D &lt; 40.
            </p>
          </>
        )}
        {compacto && data.factores.length > 0 && (
          <ul className="text-xs text-muted-foreground space-y-0.5">
            {data.factores.map((f) => (
              <li key={f.descricao}>
                {f.pontos > 0 ? '+' : ''}
                {f.pontos} — {f.descricao}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function dataCurta(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('pt-MZ')
}

export function HistoricoCredito({ clienteId }: { clienteId: string }) {
  const { data, isLoading, error } = useEmprestimosDoCliente(clienteId)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Histórico de crédito</CardTitle>
        <CardDescription>Empréstimos do cliente nesta instituição.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <Skeleton className="h-24 w-full" />}
        {error && <Alerta>{error.message}</Alerta>}
        {data && data.length === 0 && <p className="text-sm text-muted-foreground">Ainda sem empréstimos.</p>}
        {data && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">Número</th>
                  <th className="py-2 pr-3 font-medium">Pedido</th>
                  <th className="py-2 pr-3 font-medium text-right">Valor</th>
                  <th className="py-2 pr-3 font-medium">Estado</th>
                  <th className="py-2 pr-3 font-medium text-right">Em dívida</th>
                  <th className="py-2 font-medium">Atraso</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.map((e) => {
                  const s = e.estado === 'activo' ? e.situacao : null
                  return (
                    <tr key={e.id}>
                      <td className="py-2 pr-3">
                        <Link to={`/app/emprestimos/${e.id}`} className="text-primary hover:underline">
                          {e.numero}
                        </Link>
                      </td>
                      <td className="py-2 pr-3">{dataCurta(e.data_pedido)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatMZN(e.valor_principal)}</td>
                      <td className="py-2 pr-3">{NOMES_ESTADO_EMPRESTIMO[e.estado as EstadoEmprestimo] ?? e.estado}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {s ? formatMZN(s.capital_em_divida) : '—'}
                      </td>
                      <td className="py-2">
                        {s ? (
                          <Etiqueta className={CORES_CLASSE_RISCO[s.classe_risco as ClasseRisco]}>
                            {s.dias_atraso > 0 ? `${s.dias_atraso} d · ` : ''}
                            {NOMES_CLASSE_RISCO[s.classe_risco as ClasseRisco]}
                          </Etiqueta>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
