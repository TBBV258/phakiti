import { useDeferredValue, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, Circle, Pencil, Trash2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CabecalhoPagina, CampoSelect, Etiqueta } from '@/components/formulario'
import { PainelDocumentos } from '@/components/PainelDocumentos'
import { Alerta } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { formatarTelefone } from '@/modules/clientes/validacao'
import {
  useAdicionarMembro,
  useApagarDocumentoGrupo,
  useCarregarDocumentoGrupo,
  useDocumentosGrupo,
  useGrupo,
  useMembros,
  useMudarEstadoGrupo,
  useMudarPapelMembro,
  usePesquisaClientesActivos,
  useRemoverMembro,
  useVerificarDocumentoGrupo,
} from './api'
import {
  CORES_ESTADO_GRUPO,
  GRUPO_MIN_MEMBROS_PADRAO,
  NOMES_DOCUMENTO_GRUPO,
  NOMES_ESTADO_GRUPO,
  NOMES_PAPEL_MEMBRO,
  type Grupo,
  type GrupoDocumento,
  type GrupoMembro,
  type PapelMembroGrupo,
  type TipoDocumentoGrupo,
} from './tipos'
import { formatarData as data } from '@/lib/formatos'

/** Trâmites para activar o grupo (o servidor valida o mesmo) */
function Tramites({
  grupo,
  membros,
  documentos,
  minMembros,
}: {
  grupo: Grupo
  membros: GrupoMembro[]
  documentos: GrupoDocumento[]
  minMembros: number
}) {
  const { tem } = useAuth()
  const mudar = useMudarEstadoGrupo(grupo.id)
  const verificado = (t: TipoDocumentoGrupo) => documentos.some((d) => d.tipo === t && d.verificado_em)
  const itens: [string, boolean][] = [
    ['Representante definido', membros.some((m) => m.papel === 'representante')],
    [`Pelo menos ${minMembros} membros (tem ${membros.length})`, membros.length >= minMembros],
    ['Acta de constituição carregada e verificada', verificado('acta_constituicao')],
    ['Termo de responsabilidade solidária carregado e verificado', verificado('termo_solidario')],
  ]
  const completo = itens.every(([, ok]) => ok)
  const podeEditar = tem('clientes.editar')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Trâmites do grupo</CardTitle>
        <CardDescription>
          Requisitos para o grupo ficar activo e poder receber crédito. {/* TODO(confirmar) requisitos legais com jurista */}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-1.5 text-sm">
          {itens.map(([texto, ok]) => (
            <li key={texto} className="flex items-center gap-2">
              {ok ? (
                <CheckCircle2 size={16} className="text-emerald-600" />
              ) : (
                <Circle size={16} className="text-muted-foreground" />
              )}
              <span className={ok ? '' : 'text-muted-foreground'}>{texto}</span>
            </li>
          ))}
        </ul>
        {mudar.error && <Alerta>{mudar.error.message}</Alerta>}
        {podeEditar && (
          <div className="flex flex-wrap gap-2">
            {grupo.estado !== 'activo' && (
              <Button size="sm" disabled={!completo || mudar.isPending} onClick={() => mudar.mutate('activo')}>
                Activar grupo
              </Button>
            )}
            {grupo.estado === 'activo' && (
              <Button
                size="sm"
                variant="outline"
                disabled={mudar.isPending}
                onClick={() => window.confirm('Desactivar o grupo?') && mudar.mutate('inactivo')}
              >
                Desactivar
              </Button>
            )}
            {grupo.estado === 'inactivo' && (
              <Button size="sm" variant="outline" disabled={mudar.isPending} onClick={() => mudar.mutate('em_formacao')}>
                Voltar a "em formação"
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function AdicionarMembro({ grupoId, idsActuais }: { grupoId: string; idsActuais: Set<string> }) {
  const [termo, setTermo] = useState('')
  const [papel, setPapel] = useState<PapelMembroGrupo>('membro')
  const adiado = useDeferredValue(termo)
  const { data, isFetching } = usePesquisaClientesActivos(adiado)
  const adicionar = useAdicionarMembro(grupoId)
  const candidatos = data?.filter((c) => !idsActuais.has(c.id)) ?? []

  return (
    <div className="space-y-3 rounded-lg border border-dashed p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div className="space-y-1.5">
          <label htmlFor="membro-pesquisa" className="text-sm font-medium">
            Adicionar cliente activo
          </label>
          <Input
            id="membro-pesquisa"
            placeholder="Nome ou BI (mín. 2 letras)…"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
          />
        </div>
        <CampoSelect
          id="membro-papel"
          label="Papel"
          opcoes={NOMES_PAPEL_MEMBRO}
          value={papel}
          onChange={(e) => setPapel(e.target.value as PapelMembroGrupo)}
        />
      </div>
      {adicionar.error && <Alerta>{adicionar.error.message}</Alerta>}
      {adiado.trim().length >= 2 && (
        <ul className="divide-y rounded-md border text-sm">
          {isFetching && !data ? (
            <li className="p-2 text-muted-foreground">A pesquisar…</li>
          ) : candidatos.length === 0 ? (
            <li className="p-2 text-muted-foreground">Nenhum cliente activo encontrado.</li>
          ) : (
            candidatos.map((c) => (
              <li key={c.id} className="flex items-center gap-3 p-2">
                <div className="flex-1">
                  <p className="font-medium">{c.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    BI {c.bi_numero} · {formatarTelefone(c.telefone)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={adicionar.isPending}
                  onClick={() =>
                    adicionar.mutate(
                      { clienteId: c.id, papel },
                      {
                        onSuccess: () => {
                          setTermo('')
                          setPapel('membro')
                        },
                      },
                    )
                  }
                >
                  <UserPlus size={14} className="mr-1.5" />
                  Adicionar
                </Button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

function Membros({ grupo, membros, carregando }: { grupo: Grupo; membros: GrupoMembro[]; carregando: boolean }) {
  const { tem } = useAuth()
  const mudarPapel = useMudarPapelMembro(grupo.id)
  const remover = useRemoverMembro(grupo.id)
  const podeEditar = tem('clientes.editar')
  const erro = mudarPapel.error ?? remover.error

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Membros ({membros.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {erro && <Alerta>{erro.message}</Alerta>}
        {carregando ? (
          <Skeleton className="h-16 w-full" />
        ) : membros.length === 0 ? (
          <p className="text-sm text-muted-foreground">O grupo ainda não tem membros.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {membros.map((m) => (
              <li key={m.cliente_id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="flex-1 min-w-[10rem]">
                  <Link to={`/app/clientes/${m.cliente_id}`} className="font-medium hover:underline">
                    {m.clientes?.nome ?? 'Cliente'}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    BI {m.clientes?.bi_numero} · {formatarTelefone(m.clientes?.telefone)}
                  </p>
                </div>
                {podeEditar ? (
                  <select
                    aria-label={`Papel de ${m.clientes?.nome}`}
                    className="h-9 rounded-md border border-input bg-card px-2 text-sm"
                    value={m.papel}
                    disabled={mudarPapel.isPending}
                    onChange={(e) => mudarPapel.mutate({ clienteId: m.cliente_id, papel: e.target.value as PapelMembroGrupo })}
                  >
                    {Object.entries(NOMES_PAPEL_MEMBRO).map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Etiqueta className="bg-muted">{NOMES_PAPEL_MEMBRO[m.papel]}</Etiqueta>
                )}
                {podeEditar && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Remover do grupo"
                    disabled={remover.isPending}
                    onClick={() => window.confirm(`Remover ${m.clientes?.nome} do grupo?`) && remover.mutate(m.cliente_id)}
                  >
                    <Trash2 size={16} className="text-destructive" />
                    <span className="sr-only">Remover</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {(podeEditar || tem('clientes.criar')) && grupo.estado !== 'inactivo' && (
          <AdicionarMembro grupoId={grupo.id} idsActuais={new Set(membros.map((m) => m.cliente_id))} />
        )}
      </CardContent>
    </Card>
  )
}

export default function GrupoDetalhePage() {
  const { id } = useParams()
  const { tem, instituicao } = useAuth()
  const { data: grupo, isLoading, error } = useGrupo(id)
  const membros = useMembros(id ?? '')
  const docs = useDocumentosGrupo(id ?? '')
  const carregar = useCarregarDocumentoGrupo(grupo?.instituicao_id ?? '', id ?? '')
  const verificar = useVerificarDocumentoGrupo(id ?? '')
  const apagar = useApagarDocumentoGrupo(id ?? '')

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error) return <Alerta>{error.message}</Alerta>
  if (!grupo) return <Alerta>Grupo não encontrado.</Alerta>

  const minMembros = Number(instituicao?.configuracoes?.grupo_min_membros) || GRUPO_MIN_MEMBROS_PADRAO

  return (
    <div className="space-y-5 max-w-5xl">
      <CabecalhoPagina
        titulo={
          <span className="flex flex-wrap items-center gap-2">
            {grupo.nome}
            <Etiqueta className={CORES_ESTADO_GRUPO[grupo.estado]}>{NOMES_ESTADO_GRUPO[grupo.estado]}</Etiqueta>
          </span>
        }
        descricao={
          <>
            Constituído em {data(grupo.data_constituicao)}
            {grupo.local_reuniao && ` · Reúne em ${grupo.local_reuniao}`}
            {grupo.periodicidade_reuniao && ` (${grupo.periodicidade_reuniao.toLowerCase()})`}
            {' · '}
            {grupo.responsabilidade_solidaria ? 'Com responsabilidade solidária' : 'Sem responsabilidade solidária'}
          </>
        }
      >
        {tem('clientes.editar') && (
          <Button variant="outline" asChild>
            <Link to={`/app/grupos/${grupo.id}/editar`}>
              <Pencil size={16} className="mr-2" />
              Editar
            </Link>
          </Button>
        )}
      </CabecalhoPagina>

      <Tramites grupo={grupo} membros={membros.data ?? []} documentos={docs.data ?? []} minMembros={minMembros} />
      <Membros grupo={grupo} membros={membros.data ?? []} carregando={membros.isLoading} />
      {tem('documentos.ler') && (
        <PainelDocumentos
          titulo="Documentos do grupo"
          descricao="Acta de constituição e termo de responsabilidade solidária assinados pelos membros."
          nomesTipo={NOMES_DOCUMENTO_GRUPO}
          tiposComData={['acta_constituicao', 'termo_solidario']}
          rotuloData="Data do documento"
          documentos={docs.data?.map((d) => ({ ...d, data: d.data_documento }))}
          carregando={docs.isLoading}
          erro={docs.error}
          podeCarregar={tem('documentos.criar')}
          podeEditar={tem('documentos.editar')}
          aoCarregar={(d) =>
            carregar.mutateAsync({ tipo: d.tipo as TipoDocumentoGrupo, ficheiro: d.ficheiro, data: d.data, descricao: d.descricao })
          }
          aoVerificar={(docId, v) => verificar.mutateAsync({ id: docId, verificado: v })}
          aoApagar={(d) => apagar.mutateAsync(d)}
        />
      )}
      {grupo.observacoes && (
        <Card>
          <CardContent className="pt-6 text-sm whitespace-pre-wrap">{grupo.observacoes}</CardContent>
        </Card>
      )}
    </div>
  )
}
