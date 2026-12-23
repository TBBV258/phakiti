// Painel genérico de documentos (clientes e grupos): carregar, ver, verificar, apagar
import React, { useRef, useState } from 'react'
import { BadgeCheck, Eye, FileText, Loader2, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { CampoSelect, Etiqueta } from '@/components/formulario'
import { Alerta, Campo } from '@/modules/auth/componentes'
import { ACCEPT_INPUT, abrirFicheiro, formatarTamanho, validarFicheiro } from '@/lib/documentos'
import { formatarDataHora } from '@/modules/dispositivos/formatos'
import { cn } from '@/lib/utils'

export interface DocumentoPainel {
  id: string
  tipo: string
  descricao: string | null
  ficheiro_path: string
  nome_ficheiro: string
  tamanho_bytes: number
  verificado_em: string | null
  criado_em: string
  /** validade (clientes) ou data do documento (grupos) */
  data?: string | null
}

export interface NovoDocumento {
  tipo: string
  ficheiro: File
  data: string | null
  descricao: string | null
}

interface Props {
  titulo: string
  descricao?: React.ReactNode
  nomesTipo: Record<string, string>
  /** Tipos em que se pede a data (validade/data do documento) */
  tiposComData?: string[]
  rotuloData?: string
  /** Data no passado = expirado (validade) */
  dataEValidade?: boolean
  documentos: DocumentoPainel[] | undefined
  carregando: boolean
  erro?: Error | null
  podeCarregar: boolean
  podeEditar: boolean
  /** Pode devolver um aviso (ex.: guardado para enviar quando houver ligação) */
  aoCarregar: (d: NovoDocumento) => Promise<void | string>
  aoVerificar: (id: string, verificado: boolean) => Promise<void>
  aoApagar: (d: DocumentoPainel) => Promise<void>
  /** Destaques (ex.: documentos em falta) mostrados acima da lista */
  topo?: React.ReactNode
}

function hojeMaputo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date())
}

function formatarData(d: string) {
  const [a, m, dia] = d.split('-')
  return `${dia}/${m}/${a}`
}

export function PainelDocumentos(p: Props) {
  const [tipo, setTipo] = useState(Object.keys(p.nomesTipo)[0])
  const [data, setData] = useState('')
  const [descricao, setDescricao] = useState('')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [erroLocal, setErroLocal] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [aCarregar, setACarregar] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const pedeData = p.tiposComData?.includes(tipo) ?? false
  const hoje = hojeMaputo()

  async function carregar(e: React.FormEvent) {
    e.preventDefault()
    setErroLocal(null)
    setAviso(null)
    if (!ficheiro) return setErroLocal('Escolha um ficheiro.')
    const invalido = validarFicheiro(ficheiro)
    if (invalido) return setErroLocal(invalido)
    if (p.dataEValidade && pedeData && data && data < hoje) return setErroLocal('O documento já está fora da validade.')
    setACarregar(true)
    try {
      const r = await p.aoCarregar({ tipo, ficheiro, data: pedeData && data ? data : null, descricao: descricao.trim() || null })
      if (typeof r === 'string') setAviso(r)
      setFicheiro(null)
      setData('')
      setDescricao('')
      if (inputRef.current) inputRef.current.value = ''
    } catch (err) {
      setErroLocal(err instanceof Error ? err.message : 'Falha ao carregar.')
    } finally {
      setACarregar(false)
    }
  }

  async function executar(id: string, accao: () => Promise<void>) {
    setErroLocal(null)
    setOcupado(id)
    try {
      await accao()
    } catch (err) {
      setErroLocal(err instanceof Error ? err.message : 'Ocorreu um erro.')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{p.titulo}</CardTitle>
        {p.descricao && <CardDescription>{p.descricao}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">
        {p.topo}
        {p.erro && <Alerta>{p.erro.message}</Alerta>}
        {erroLocal && <Alerta>{erroLocal}</Alerta>}
        {aviso && <Alerta tipo="info">{aviso}</Alerta>}

        {p.carregando ? (
          <Skeleton className="h-20 w-full" />
        ) : !p.documentos?.length ? (
          <p className="text-sm text-muted-foreground">Sem documentos carregados.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {p.documentos.map((d) => {
              const expirado = p.dataEValidade && !!d.data && d.data < hoje
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-3 p-3">
                  <FileText size={18} className="text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-[12rem]">
                    <p className="text-sm font-medium">
                      {p.nomesTipo[d.tipo] ?? d.tipo}
                      {d.descricao && <span className="font-normal text-muted-foreground"> · {d.descricao}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {d.nome_ficheiro} · {formatarTamanho(d.tamanho_bytes)} · {formatarDataHora(d.criado_em)}
                      {d.data && (
                        <span className={cn(expirado && 'text-destructive font-medium')}>
                          {' '}
                          · {p.rotuloData ?? 'Data'}: {formatarData(d.data)}
                          {expirado && ' (expirado)'}
                        </span>
                      )}
                    </p>
                  </div>
                  {d.verificado_em ? (
                    <Etiqueta className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                      <BadgeCheck size={12} className="mr-1" />
                      Verificado
                    </Etiqueta>
                  ) : (
                    <Etiqueta className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Por verificar</Etiqueta>
                  )}
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Ver documento"
                      disabled={ocupado === d.id}
                      onClick={() => executar(d.id, () => abrirFicheiro(d.ficheiro_path))}
                    >
                      <Eye size={16} />
                      <span className="sr-only">Ver</span>
                    </Button>
                    {p.podeEditar && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ocupado === d.id}
                        onClick={() => executar(d.id, () => p.aoVerificar(d.id, !d.verificado_em))}
                      >
                        {d.verificado_em ? 'Anular verificação' : 'Verificar'}
                      </Button>
                    )}
                    {p.podeEditar && !d.verificado_em && (
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Apagar"
                        disabled={ocupado === d.id}
                        onClick={() => {
                          if (window.confirm(`Apagar "${d.nome_ficheiro}"?`)) executar(d.id, () => p.aoApagar(d))
                        }}
                      >
                        <Trash2 size={16} className="text-destructive" />
                        <span className="sr-only">Apagar</span>
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {p.podeCarregar && (
          <form onSubmit={carregar} className="grid gap-3 rounded-lg border border-dashed p-4 sm:grid-cols-2">
            <CampoSelect id="doc-tipo" label="Tipo de documento" opcoes={p.nomesTipo} value={tipo} onChange={(e) => setTipo(e.target.value)} />
            {pedeData ? (
              <Campo
                id="doc-data"
                type="date"
                label={p.rotuloData ?? 'Data'}
                value={data}
                onChange={(e) => setData(e.target.value)}
              />
            ) : (
              <Campo
                id="doc-descricao"
                label="Descrição (opcional)"
                value={descricao}
                maxLength={200}
                onChange={(e) => setDescricao(e.target.value)}
              />
            )}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="doc-ficheiro" className="text-sm font-medium">
                Ficheiro (PDF ou imagem, até 10 MB)
              </label>
              <input
                ref={inputRef}
                id="doc-ficheiro"
                type="file"
                accept={ACCEPT_INPUT}
                onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)}
                className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" disabled={aCarregar || !ficheiro}>
                {aCarregar ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Upload size={16} className="mr-2" />}
                Carregar documento
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
