import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Plus, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CabecalhoPagina, Etiqueta } from '@/components/formulario'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import { useGrupos } from './api'
import { CORES_ESTADO_GRUPO, NOMES_ESTADO_GRUPO } from './tipos'

export default function GruposPage() {
  const { tem } = useAuth()
  const [pesquisa, setPesquisa] = useState('')
  const termo = useDeferredValue(pesquisa)
  const { data, isLoading, error } = useGrupos(termo)

  return (
    <div>
      <CabecalhoPagina titulo="Grupos solidários" descricao="Grupos de clientes com responsabilidade solidária pelo crédito.">
        <Button variant="ghost" asChild>
          <Link to="/app/clientes">
            <ArrowLeft size={16} className="mr-2" />
            Clientes
          </Link>
        </Button>
        {tem('clientes.criar') && (
          <Button asChild>
            <Link to="/app/grupos/novo">
              <Plus size={16} className="mr-2" />
              Novo grupo
            </Link>
          </Button>
        )}
      </CabecalhoPagina>

      <div className="relative mb-4 max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Nome do grupo…"
          value={pesquisa}
          onChange={(e) => setPesquisa(e.target.value)}
          aria-label="Pesquisar grupos"
        />
      </div>

      {error && <Alerta>{error.message}</Alerta>}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : !data?.length ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {termo ? 'Nenhum grupo corresponde à pesquisa.' : 'Ainda não há grupos.'}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((g) => (
            <Link key={g.id} to={`/app/grupos/${g.id}`}>
              <Card className="h-full transition-colors hover:border-primary/50">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{g.nome}</p>
                    <Etiqueta className={CORES_ESTADO_GRUPO[g.estado]}>{NOMES_ESTADO_GRUPO[g.estado]}</Etiqueta>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Users size={14} />
                    {g.grupo_membros?.[0]?.count ?? 0} membro(s)
                  </p>
                  {g.local_reuniao && <p className="text-xs text-muted-foreground">Reúne em: {g.local_reuniao}</p>}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
