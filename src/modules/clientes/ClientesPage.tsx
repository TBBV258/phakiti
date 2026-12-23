import { useDeferredValue, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { FileSpreadsheet, Plus, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CabecalhoPagina, Etiqueta } from '@/components/formulario'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import { useClientes, usePontuacoesClientes } from './api'
import { EtiquetaPontuacao } from './Pontuacao'
import { CORES_ESTADO_CLIENTE, CORES_RISCO, NOMES_ESTADO_CLIENTE, NOMES_RISCO, type EstadoCliente } from './tipos'
import { formatarTelefone } from './validacao'

export default function ClientesPage() {
  const { tem } = useAuth()
  const navigate = useNavigate()
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso
  const [pesquisa, setPesquisa] = useState('')
  const [estado, setEstado] = useState<EstadoCliente | ''>('activo')
  const termo = useDeferredValue(pesquisa)
  const { data, isLoading, error } = useClientes(termo, estado)
  const { data: pontuacoes } = usePontuacoesClientes()

  return (
    <div>
      <CabecalhoPagina titulo="Clientes" descricao="Pesquise por nome, BI, NUIT ou telefone.">
        <Button variant="outline" asChild>
          <Link to="/app/grupos">
            <Users size={16} className="mr-2" />
            Grupos solidários
          </Link>
        </Button>
        {tem('clientes.criar') && (
          <Button variant="outline" asChild>
            <Link to="/app/clientes/importar">
              <FileSpreadsheet size={16} className="mr-2" />
              Importar Excel
            </Link>
          </Button>
        )}
        {tem('clientes.criar') && (
          <Button asChild>
            <Link to="/app/clientes/novo">
              <Plus size={16} className="mr-2" />
              Novo cliente
            </Link>
          </Button>
        )}
      </CabecalhoPagina>
      {aviso && (
        <div className="mb-4">
          <Alerta tipo="info">{aviso}</Alerta>
        </div>
      )}

      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[14rem]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Nome, BI, NUIT ou telefone…"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            aria-label="Pesquisar clientes"
          />
        </div>
        <div className="flex rounded-md border p-0.5 text-sm" role="group" aria-label="Filtrar por estado">
          {(
            [
              ['activo', 'Activos'],
              ['inactivo', 'Inactivos'],
              ['bloqueado', 'Bloqueados'],
              ['', 'Todos'],
            ] as const
          ).map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setEstado(valor)}
              className={
                'rounded px-3 py-1.5 ' + (estado === valor ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')
              }
            >
              {texto}
            </button>
          ))}
        </div>
      </div>

      {error && <Alerta>{error.message}</Alerta>}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !data?.length ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              {termo ? 'Nenhum cliente corresponde à pesquisa.' : 'Ainda não há clientes registados.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Nome</th>
                    <th className="px-4 py-2.5 font-medium">BI</th>
                    <th className="px-4 py-2.5 font-medium hidden md:table-cell">NUIT</th>
                    <th className="px-4 py-2.5 font-medium hidden sm:table-cell">Telefone</th>
                    <th className="px-4 py-2.5 font-medium hidden lg:table-cell">Bairro</th>
                    <th className="px-4 py-2.5 font-medium">Risco</th>
                    <th className="px-4 py-2.5 font-medium hidden sm:table-cell">Pontuação</th>
                    <th className="px-4 py-2.5 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((c) => (
                    <tr
                      key={c.id}
                      className="border-b last:border-0 hover:bg-muted/40 cursor-pointer"
                      onClick={() => navigate(`/app/clientes/${c.id}`)}
                    >
                      <td className="px-4 py-2.5 font-medium">
                        <Link to={`/app/clientes/${c.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                          {c.nome}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs">{c.bi_numero}</td>
                      <td className="px-4 py-2.5 font-mono text-xs hidden md:table-cell">{c.nuit ?? '—'}</td>
                      <td className="px-4 py-2.5 hidden sm:table-cell whitespace-nowrap">{formatarTelefone(c.telefone)}</td>
                      <td className="px-4 py-2.5 hidden lg:table-cell">{c.bairro ?? '—'}</td>
                      <td className="px-4 py-2.5">
                        <Etiqueta className={CORES_RISCO[c.risco_cliente]}>{NOMES_RISCO[c.risco_cliente]}</Etiqueta>
                      </td>
                      <td className="px-4 py-2.5 hidden sm:table-cell">
                        {pontuacoes?.get(c.id) ? (
                          <EtiquetaPontuacao {...pontuacoes.get(c.id)!} />
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Etiqueta className={CORES_ESTADO_CLIENTE[c.estado]}>{NOMES_ESTADO_CLIENTE[c.estado]}</Etiqueta>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      {data && data.length >= 200 && (
        <p className="mt-2 text-xs text-muted-foreground">A mostrar os primeiros 200 resultados. Refine a pesquisa.</p>
      )}
    </div>
  )
}
