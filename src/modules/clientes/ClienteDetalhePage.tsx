import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CabecalhoPagina, Etiqueta } from '@/components/formulario'
import { PainelDocumentos } from '@/components/PainelDocumentos'
import { Alerta, Campo } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { formatMZN, parseMZN } from '@/lib/money'
import {
  useAdicionarReferencia,
  useApagarDocumentoCliente,
  useCarregarDocumentoCliente,
  useCliente,
  useDocumentosCliente,
  useDocumentosEmFalta,
  useGruposDoCliente,
  useReferencias,
  useRemoverReferencia,
  useVerificarDocumentoCliente,
} from './api'
import {
  CORES_ESTADO_CLIENTE,
  CORES_RISCO,
  DOCUMENTOS_COM_VALIDADE,
  NOMES_DOCUMENTO_CLIENTE,
  NOMES_ESTADO_CIVIL,
  NOMES_ESTADO_CLIENTE,
  NOMES_GENERO,
  NOMES_RISCO,
  type Cliente,
  type TipoDocumentoCliente,
} from './tipos'
import { esquemaReferencia, formatarTelefone, type FormReferencia } from './validacao'
import { NOMES_PAPEL_MEMBRO } from '@/modules/grupos/tipos'
import { HistoricoCredito, PontuacaoRisco } from './Pontuacao'
import { formatarData as data } from '@/lib/formatos'

function DadosCliente({ c }: { c: Cliente }) {
  const linhas: [string, React.ReactNode][] = [
    ['BI', c.bi_numero],
    ['Validade do BI', data(c.bi_validade)],
    ['NUIT', c.nuit ?? '—'],
    ['Data de nascimento', data(c.data_nascimento)],
    ['Género', c.genero ? NOMES_GENERO[c.genero] : '—'],
    ['Estado civil', c.estado_civil ? NOMES_ESTADO_CIVIL[c.estado_civil] : '—'],
    ['Telefone', formatarTelefone(c.telefone)],
    ['Telefone alternativo', formatarTelefone(c.telefone_alternativo)],
    ['Email', c.email ?? '—'],
    ['Província', c.provincia ?? '—'],
    ['Distrito / cidade', c.distrito ?? '—'],
    ['Bairro', c.bairro ?? '—'],
    ['Morada', c.morada ?? '—'],
    ['Actividade', c.actividade ?? '—'],
    ['Local de trabalho', c.local_trabalho ?? '—'],
    ['Rendimento mensal', c.rendimento_declarado != null ? formatMZN(c.rendimento_declarado) : '—'],
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Dados do cliente</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {linhas.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="font-medium break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {c.observacoes && (
          <div className="mt-4 rounded-md bg-muted/50 p-3 text-sm">
            <p className="text-xs text-muted-foreground mb-1">Observações</p>
            <p className="whitespace-pre-wrap">{c.observacoes}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** Lista de documentos obrigatórios em falta, com simulação do valor do empréstimo */
function DocumentosEmFalta({ clienteId }: { clienteId: string }) {
  const [valorTexto, setValorTexto] = useState('')
  let valor: string | null = null
  try {
    if (valorTexto.trim()) valor = parseMZN(valorTexto).toFixed(2)
  } catch {
    valor = null
  }
  const { data, isLoading } = useDocumentosEmFalta(clienteId, valor)

  return (
    <div className="rounded-lg border p-3 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[12rem]">
          <p className="text-sm font-medium">Documentos obrigatórios</p>
          <p className="text-xs text-muted-foreground">
            Indique o valor pretendido para ver se é exigido registo criminal (limite definido em Configurações).
          </p>
        </div>
        <Input
          className="w-44"
          inputMode="decimal"
          placeholder="Valor do empréstimo"
          aria-label="Valor do empréstimo pretendido (MT)"
          value={valorTexto}
          onChange={(e) => setValorTexto(e.target.value)}
        />
      </div>
      {isLoading ? (
        <Skeleton className="h-6 w-1/2" />
      ) : !data?.length ? (
        <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 size={16} /> Todos os documentos obrigatórios estão carregados, válidos e verificados.
        </p>
      ) : (
        <ul className="space-y-1">
          {data.map((d) => (
            <li key={d.tipo} className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>
                <strong>{NOMES_DOCUMENTO_CLIENTE[d.tipo]}</strong>
                {d.motivo.startsWith('Carregado') ? ': ' : ' em falta ou expirado — '}
                {d.motivo.toLowerCase()}.
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Documentos({ c }: { c: Cliente }) {
  const { tem } = useAuth()
  const docs = useDocumentosCliente(c.id)
  const carregar = useCarregarDocumentoCliente(c.instituicao_id, c.id)
  const verificar = useVerificarDocumentoCliente(c.id)
  const apagar = useApagarDocumentoCliente(c.id)

  return (
    <PainelDocumentos
      titulo="Documentos"
      descricao="Ficheiros guardados em armazenamento privado da instituição; abertos por ligação temporária."
      nomesTipo={NOMES_DOCUMENTO_CLIENTE}
      tiposComData={DOCUMENTOS_COM_VALIDADE}
      rotuloData="Validade"
      dataEValidade
      documentos={docs.data?.map((d) => ({ ...d, data: d.validade }))}
      carregando={docs.isLoading}
      erro={docs.error}
      podeCarregar={tem('documentos.criar') && c.estado !== 'bloqueado'}
      podeEditar={tem('documentos.editar')}
      aoCarregar={async (d) => {
        const offline = await carregar.mutateAsync({
          tipo: d.tipo as TipoDocumentoCliente,
          ficheiro: d.ficheiro,
          validade: d.data,
          descricao: d.descricao,
        })
        if (offline) return 'Sem ligação: o documento ficou guardado neste dispositivo e será enviado automaticamente quando houver rede.'
      }}
      aoVerificar={(id, verificado) => verificar.mutateAsync({ id, verificado })}
      aoApagar={(d) => apagar.mutateAsync(docs.data!.find((x) => x.id === d.id)!)}
      topo={<DocumentosEmFalta clienteId={c.id} />}
    />
  )
}

function Referencias({ clienteId }: { clienteId: string }) {
  const { tem } = useAuth()
  const { data, isLoading, error } = useReferencias(clienteId)
  const adicionar = useAdicionarReferencia(clienteId)
  const remover = useRemoverReferencia(clienteId)
  const podeEditar = tem('clientes.editar') || tem('clientes.criar')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormReferencia, unknown, { nome: string; telefone: string; relacao: string; morada: string | null }>({
    resolver: zodResolver(esquemaReferencia),
    defaultValues: { nome: '', telefone: '', relacao: '', morada: '' },
  })

  const submeter = handleSubmit(async (r) => {
    try {
      await adicionar.mutateAsync(r)
      reset()
    } catch {
      // erro mostrado via adicionar.error
    }
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Referências pessoais</CardTitle>
        <CardDescription>Pessoas que conhecem o cliente e podem ser contactadas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <Alerta>{error.message}</Alerta>}
        {remover.error && <Alerta>{remover.error.message}</Alerta>}
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : !data?.length ? (
          <p className="text-sm text-muted-foreground">Sem referências.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.map((r) => (
              <li key={r.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="flex-1">
                  <p className="font-medium">
                    {r.nome} <span className="font-normal text-muted-foreground">· {r.relacao}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatarTelefone(r.telefone)}
                    {r.morada && ` · ${r.morada}`}
                  </p>
                </div>
                {tem('clientes.editar') && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Remover"
                    disabled={remover.isPending}
                    onClick={() => window.confirm(`Remover a referência ${r.nome}?`) && remover.mutate(r.id)}
                  >
                    <Trash2 size={16} className="text-destructive" />
                    <span className="sr-only">Remover</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {podeEditar && (
          <form onSubmit={submeter} noValidate className="grid gap-3 rounded-lg border border-dashed p-4 sm:grid-cols-2">
            <Campo id="ref-nome" label="Nome" erro={errors.nome?.message} {...register('nome')} />
            <Campo id="ref-telefone" type="tel" label="Telefone" placeholder="84 123 4567" erro={errors.telefone?.message} {...register('telefone')} />
            <Campo id="ref-relacao" label="Relação" placeholder="Irmão, vizinho, colega…" erro={errors.relacao?.message} {...register('relacao')} />
            <Campo id="ref-morada" label="Morada (opcional)" erro={errors.morada?.message} {...register('morada')} />
            {adicionar.error && (
              <div className="sm:col-span-2">
                <Alerta>{adicionar.error.message}</Alerta>
              </div>
            )}
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={isSubmitting}>
                Adicionar referência
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

function Grupos({ clienteId }: { clienteId: string }) {
  const { data, isLoading } = useGruposDoCliente(clienteId)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Grupos solidários</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-8 w-full" />
        ) : !data?.length ? (
          <p className="text-sm text-muted-foreground">Não pertence a nenhum grupo.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.map(
              (m) =>
                m.grupos && (
                  <li key={m.grupos.id}>
                    <Link to={`/app/grupos/${m.grupos.id}`} className="font-medium hover:underline">
                      {m.grupos.nome}
                    </Link>{' '}
                    <span className="text-muted-foreground">
                      · {NOMES_PAPEL_MEMBRO[m.papel as keyof typeof NOMES_PAPEL_MEMBRO] ?? m.papel}
                    </span>
                  </li>
                ),
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

export default function ClienteDetalhePage() {
  const { id } = useParams()
  const { tem } = useAuth()
  const { data: c, isLoading, error } = useCliente(id)

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error) return <Alerta>{error.message}</Alerta>
  if (!c) return <Alerta>Cliente não encontrado.</Alerta>

  return (
    <div className="space-y-5 max-w-5xl">
      <CabecalhoPagina
        titulo={
          <span className="flex flex-wrap items-center gap-2">
            {c.nome}
            <Etiqueta className={CORES_ESTADO_CLIENTE[c.estado]}>{NOMES_ESTADO_CLIENTE[c.estado]}</Etiqueta>
            <Etiqueta className={CORES_RISCO[c.risco_cliente]}>Risco {NOMES_RISCO[c.risco_cliente].toLowerCase()}</Etiqueta>
          </span>
        }
        descricao="Dados, histórico de crédito e pontuação de risco do cliente."
      >
        {tem('clientes.editar') && (
          <Button variant="outline" asChild>
            <Link to={`/app/clientes/${c.id}/editar`}>
              <Pencil size={16} className="mr-2" />
              Editar
            </Link>
          </Button>
        )}
      </CabecalhoPagina>

      {c.estado === 'bloqueado' && <Alerta>Cliente bloqueado: não pode receber novos créditos.</Alerta>}

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <DadosCliente c={c} />
        <PontuacaoRisco clienteId={c.id} />
      </div>
      {tem('emprestimos.ler') && <HistoricoCredito clienteId={c.id} />}
      {tem('documentos.ler') && <Documentos c={c} />}
      <div className="grid gap-5 lg:grid-cols-2">
        <Referencias clienteId={c.id} />
        <Grupos clienteId={c.id} />
      </div>
    </div>
  )
}
