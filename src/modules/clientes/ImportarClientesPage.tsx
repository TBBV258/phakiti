import React from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Download, FileSpreadsheet, Loader2, RotateCcw, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CabecalhoPagina, Etiqueta } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { cn } from '@/lib/utils'
import {
  ACCEPT_EXCEL,
  MAX_LINHAS,
  descarregarModelo,
  descarregarRelatorio,
  importarLinhas,
  lerFicheiro,
  type EstadoLinha,
  type LinhaImportacao,
  type ResultadoLeitura,
} from './importacao'

const ROTULO: Record<EstadoLinha, string> = {
  valida: 'Pronto',
  erro: 'Com erros',
  duplicada: 'Já existe',
  importada: 'Importado',
  falhou: 'Falhou',
}

const COR: Record<EstadoLinha, string> = {
  valida: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  erro: 'bg-destructive/15 text-destructive',
  duplicada: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  importada: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  falhou: 'bg-destructive/15 text-destructive',
}

type Filtro = EstadoLinha | 'todas'
type Fase = 'escolher' | 'rever' | 'a_importar' | 'concluido'

export default function ImportarClientesPage() {
  const qc = useQueryClient()
  const entrada = React.useRef<HTMLInputElement>(null)
  const [fase, setFase] = React.useState<Fase>('escolher')
  const [nomeFicheiro, setNomeFicheiro] = React.useState('')
  const [resultado, setResultado] = React.useState<ResultadoLeitura | null>(null)
  const [erro, setErro] = React.useState<string | null>(null)
  const [aLer, setALer] = React.useState(false)
  const [aArrastar, setAArrastar] = React.useState(false)
  const [progresso, setProgresso] = React.useState({ feitas: 0, total: 0 })
  const [filtro, setFiltro] = React.useState<Filtro>('todas')
  // As linhas são alteradas no lugar durante a importação; este contador força o redesenho
  const [, setVersao] = React.useState(0)

  const linhas = resultado?.linhas ?? []
  const contar = (e: EstadoLinha) => linhas.filter((l) => l.estado === e).length
  const validas = contar('valida')
  const problemas = contar('erro') + contar('duplicada') + contar('falhou')
  const visiveis = filtro === 'todas' ? linhas : linhas.filter((l) => l.estado === filtro)

  async function escolher(ficheiro: File | undefined) {
    if (!ficheiro) return
    setErro(null)
    setALer(true)
    setNomeFicheiro(ficheiro.name)
    try {
      const r = await lerFicheiro(ficheiro)
      setResultado(r)
      setFiltro(r.linhas.some((l) => l.estado !== 'valida') ? 'todas' : 'valida')
      setFase('rever')
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setALer(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  async function importar() {
    if (!resultado) return
    setErro(null)
    setFase('a_importar')
    try {
      await importarLinhas(resultado.linhas, (feitas, total) => {
        setProgresso({ feitas, total })
        setVersao((v) => v + 1)
      })
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      qc.invalidateQueries({ queryKey: ['clientes', 'lista'] })
      setFiltro('todas')
      setFase('concluido')
    }
  }

  function recomecar() {
    setResultado(null)
    setErro(null)
    setFase('escolher')
    setNomeFicheiro('')
  }

  return (
    <div className="max-w-5xl">
      <CabecalhoPagina
        titulo="Importar clientes"
        descricao="Registe muitos clientes de uma vez a partir de uma folha de Excel preenchida."
      >
      </CabecalhoPagina>

      {erro && (
        <div className="mb-4">
          <Alerta>{erro}</Alerta>
        </div>
      )}

      {fase === 'escolher' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Descarregue o modelo</CardTitle>
              <CardDescription>
                O modelo traz as colunas certas, as instruções e um exemplo preenchido. Obrigatórios: nome, número do BI e
                telefone.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" onClick={() => descarregarModelo().catch((e) => setErro((e as Error).message))}>
                <Download size={16} className="mr-2" />
                Modelo Excel (.xlsx)
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">2. Carregue o ficheiro preenchido</CardTitle>
              <CardDescription>
                Excel (.xlsx, .xls) ou CSV, até {MAX_LINHAS} clientes. Nada é gravado antes de rever.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label
                onDragOver={(e) => {
                  e.preventDefault()
                  setAArrastar(true)
                }}
                onDragLeave={() => setAArrastar(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setAArrastar(false)
                  escolher(e.dataTransfer.files[0])
                }}
                className={cn(
                  'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm text-muted-foreground transition-colors hover:bg-muted/40',
                  aArrastar && 'border-primary bg-primary/5',
                )}
              >
                {aLer ? <Loader2 size={28} className="animate-spin" /> : <FileSpreadsheet size={28} />}
                <span>{aLer ? `A ler ${nomeFicheiro}…` : 'Arraste o ficheiro para aqui ou clique para escolher'}</span>
                <input
                  ref={entrada}
                  type="file"
                  accept={ACCEPT_EXCEL}
                  className="sr-only"
                  disabled={aLer}
                  onChange={(e) => escolher(e.target.files?.[0])}
                />
              </label>
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardContent className="pt-6 text-sm text-muted-foreground space-y-1.5">
              <p>
                <strong className="text-foreground">Como funciona:</strong> cada linha é verificada com as mesmas regras do
                formulário (BI com 12 dígitos e 1 letra, NUIT com 9 dígitos, telemóvel 82–87, idade mínima, etc.).
              </p>
              <p>
                Clientes cujo BI ou NUIT já existe na instituição não são importados nem alterados. As linhas com erros
                ficam de fora e pode descarregá-las num Excel com o motivo, corrigir e voltar a importar.
              </p>
              <p>Os documentos (BI, declaração do bairro, etc.) carregam-se depois, na ficha de cada cliente.</p>
            </CardContent>
          </Card>
        </div>
      )}

      {fase !== 'escolher' && resultado && (
        <div className="space-y-4">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <p className="font-medium flex items-center gap-2">
                    <FileSpreadsheet size={16} className="text-primary" />
                    {nomeFicheiro}
                  </p>
                  <p className="text-muted-foreground">
                    Folha “{resultado.folha}” · {linhas.length} {linhas.length === 1 ? 'cliente' : 'clientes'} no ficheiro
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {fase === 'rever' && (
                    <>
                      <Button variant="outline" onClick={recomecar}>
                        <RotateCcw size={16} className="mr-2" />
                        Outro ficheiro
                      </Button>
                      <Button onClick={importar} disabled={!validas}>
                        <Upload size={16} className="mr-2" />
                        Importar {validas} {validas === 1 ? 'cliente' : 'clientes'}
                      </Button>
                    </>
                  )}
                  {fase === 'concluido' && (
                    <>
                      <Button variant="outline" onClick={recomecar}>
                        <RotateCcw size={16} className="mr-2" />
                        Importar outro ficheiro
                      </Button>
                      <Button asChild>
                        <Link to="/app/clientes">Ver clientes</Link>
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {fase === 'a_importar' && (
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${progresso.total ? (100 * progresso.feitas) / progresso.total : 0}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-2">
                    <Loader2 size={12} className="animate-spin" />A gravar {progresso.feitas} de {progresso.total}… Não feche
                    esta página.
                  </p>
                </div>
              )}

              {fase === 'concluido' && (
                <Alerta tipo={contar('importada') ? 'sucesso' : 'erro'}>
                  {contar('importada')} {contar('importada') === 1 ? 'cliente importado' : 'clientes importados'}
                  {problemas > 0 && ` · ${problemas} por corrigir ou já existentes`}.
                </Alerta>
              )}

              {fase === 'rever' && problemas > 0 && validas > 0 && (
                <Alerta tipo="info">
                  Só as {validas} linhas prontas serão importadas. As restantes ficam de fora; pode descarregá-las para
                  corrigir.
                </Alerta>
              )}

              {resultado.colunasIgnoradas.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Colunas não reconhecidas (ignoradas): {resultado.colunasIgnoradas.join(', ')}.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap rounded-md border p-0.5 text-sm" role="group" aria-label="Filtrar linhas">
                  {(['todas', 'valida', 'importada', 'erro', 'duplicada', 'falhou'] as const)
                    .filter((f) => f === 'todas' || contar(f) > 0)
                    .map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFiltro(f)}
                        className={cn(
                          'rounded px-3 py-1.5',
                          filtro === f ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
                        )}
                      >
                        {f === 'todas' ? 'Todas' : ROTULO[f]} ({f === 'todas' ? linhas.length : contar(f)})
                      </button>
                    ))}
                </div>
                {problemas > 0 && fase !== 'a_importar' && (
                  <Button variant="outline" size="sm" onClick={() => descarregarRelatorio(linhas)}>
                    <Download size={14} className="mr-2" />
                    Descarregar linhas por corrigir
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <TabelaLinhas linhas={visiveis} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

const LIMITE_TABELA = 500

function TabelaLinhas({ linhas }: { linhas: LinhaImportacao[] }) {
  if (!linhas.length) return <p className="p-8 text-center text-sm text-muted-foreground">Nenhuma linha neste filtro.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-medium w-16">Linha</th>
            <th className="px-4 py-2.5 font-medium">Nome</th>
            <th className="px-4 py-2.5 font-medium hidden sm:table-cell">BI</th>
            <th className="px-4 py-2.5 font-medium hidden md:table-cell">Telefone</th>
            <th className="px-4 py-2.5 font-medium">Situação</th>
          </tr>
        </thead>
        <tbody>
          {linhas.slice(0, LIMITE_TABELA).map((l) => (
            <tr key={l.linha} className="border-b last:border-0 align-top">
              <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{l.linha}</td>
              <td className="px-4 py-2.5 font-medium">{l.nome || <span className="text-muted-foreground">—</span>}</td>
              <td className="px-4 py-2.5 font-mono text-xs hidden sm:table-cell">{l.bi || '—'}</td>
              <td className="px-4 py-2.5 hidden md:table-cell whitespace-nowrap">{l.telefone || '—'}</td>
              <td className="px-4 py-2.5">
                <Etiqueta className={COR[l.estado]}>{ROTULO[l.estado]}</Etiqueta>
                {l.erros.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {l.erros.map((e) => (
                      <li key={e}>• {e}</li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {linhas.length > LIMITE_TABELA && (
        <p className="border-t p-3 text-center text-xs text-muted-foreground">
          A mostrar as primeiras {LIMITE_TABELA} de {linhas.length} linhas. Descarregue o relatório para ver todas as linhas
          por corrigir.
        </p>
      )}
    </div>
  )
}
