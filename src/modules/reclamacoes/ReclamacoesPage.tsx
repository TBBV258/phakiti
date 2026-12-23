// Livro de reclamações electrónico (Fase 6): registo, prazos de 30 + 10 dias, resposta escrita.
// O serviço de reclamações é autónomo: só o perfil "Reclamações" regista e responde;
// administrador e auditor consultam.
import { useMemo, useState } from 'react'
import { AlertTriangle, ChevronDown, ChevronUp, Clock, FileDown, MessageSquareWarning, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CabecalhoPagina, CampoSelect, CampoTextoLongo, Etiqueta } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { useUtilizadores } from '@/modules/cobranca/api'
import { cn } from '@/lib/utils'
import {
  ReclamacoesSemMigracao,
  useProcurarClientes,
  useProrrogarReclamacao,
  useReclamacoes,
  useRegistarReclamacao,
  useResponderReclamacao,
} from './api'
import { gerarComprovativoReclamacao, gerarRespostaReclamacao } from './reclamacao-pdf'
import {
  CORES_PRAZO,
  DIAS_ALERTA,
  NOMES_CANAL,
  NOMES_CATEGORIA,
  NOMES_ESTADO_RECLAMACAO,
  PRORROGACAO_DIAS,
  situacaoPrazo,
  textoPrazo,
  type CanalReclamacao,
  type CategoriaReclamacao,
  type Reclamacao,
} from './tipos'
import { formatarDataHoraCurta as dataHora } from '@/lib/formatos'

const dataCurta = (iso: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('pt-MZ') : '—'

const mesCorrente = () => new Date().toISOString().slice(0, 7)

/** Data e hora local no formato do <input type="datetime-local"> */
function agoraLocal() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

function FormularioReclamacao({ aoFechar }: { aoFechar: (numero?: string) => void }) {
  const registar = useRegistarReclamacao()
  const [id] = useState(() => crypto.randomUUID())
  const [procura, setProcura] = useState('')
  const { data: sugestoes = [] } = useProcurarClientes(procura)
  const [clienteId, setClienteId] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [identificacao, setIdentificacao] = useState('')
  const [nacionalidade, setNacionalidade] = useState('Moçambicana')
  const [endereco, setEndereco] = useState('')
  const [contacto, setContacto] = useState('')
  const [canal, setCanal] = useState<CanalReclamacao>('presencial')
  const [categoria, setCategoria] = useState<CategoriaReclamacao>('atendimento')
  const [conteudo, setConteudo] = useState('')
  const [recebidaEm, setRecebidaEm] = useState(agoraLocal)
  const [confirmada, setConfirmada] = useState(false)
  const [erro, setErro] = useState('')

  async function guardar() {
    setErro('')
    try {
      await registar.mutateAsync({
        id,
        nome: nome.trim(),
        identificacao: identificacao.trim(),
        nacionalidade: nacionalidade.trim(),
        endereco: endereco.trim(),
        contacto: contacto.trim(),
        canal,
        categoria,
        conteudo: conteudo.trim(),
        recebidaEm: new Date(recebidaEm).toISOString(),
        confirmada,
        clienteId,
        emprestimoId: null,
      })
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível registar a reclamação.')
    }
  }

  return (
    <Card className="p-5 space-y-4">
      <h2 className="font-semibold">Nova reclamação</h2>

      <div className="space-y-1.5">
        <Label htmlFor="rec-procura">Cliente da instituição? (opcional)</Label>
        <Input
          id="rec-procura"
          value={procura}
          onChange={(e) => {
            setProcura(e.target.value)
            setClienteId(null)
          }}
          placeholder="Procurar por nome ou BI para preencher os dados"
        />
        {!clienteId && sugestoes.length > 0 && (
          <ul className="rounded-md border border-border divide-y text-sm">
            {sugestoes.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-muted"
                  onClick={() => {
                    setClienteId(c.id)
                    setProcura(c.nome)
                    setNome(c.nome)
                    setIdentificacao(c.bi_numero ? `BI ${c.bi_numero}` : '')
                    setContacto(c.telefone ?? '')
                    setEndereco([c.morada, c.bairro, c.distrito].filter(Boolean).join(', '))
                  }}
                >
                  {c.nome} <span className="text-muted-foreground">{c.bi_numero ?? ''}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Nome do reclamante</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
        <div><Label>Documento de identificação</Label><Input value={identificacao} onChange={(e) => setIdentificacao(e.target.value)} placeholder="Ex.: BI 110100123456A" /></div>
        <div><Label>Nacionalidade</Label><Input value={nacionalidade} onChange={(e) => setNacionalidade(e.target.value)} /></div>
        <div><Label>Contacto (telefone ou email)</Label><Input value={contacto} onChange={(e) => setContacto(e.target.value)} /></div>
        <div className="sm:col-span-2"><Label>Endereço</Label><Input value={endereco} onChange={(e) => setEndereco(e.target.value)} /></div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <CampoSelect id="rec-canal" label="Canal" value={canal} onChange={(e) => setCanal(e.target.value as CanalReclamacao)} opcoes={NOMES_CANAL} />
        <CampoSelect id="rec-cat" label="Assunto" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaReclamacao)} opcoes={NOMES_CATEGORIA} />
        <div><Label>Recebida em</Label><Input type="datetime-local" value={recebidaEm} max={agoraLocal()} onChange={(e) => setRecebidaEm(e.target.value)} /></div>
      </div>

      <CampoTextoLongo id="rec-conteudo" label="Reclamação" rows={5} value={conteudo} onChange={(e) => setConteudo(e.target.value)} ajuda="Escreva o que o reclamante descreve, com as palavras dele sempre que possível." />

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={confirmada} onChange={(e) => setConfirmada(e.target.checked)} />
        O reclamante leu e confirmou o texto registado (ou assinou o comprovativo).
      </label>

      {erro && <Alerta>{erro}</Alerta>}
      <div className="flex gap-2">
        <Button onClick={() => void guardar()} disabled={registar.isPending}>{registar.isPending ? 'A registar…' : 'Registar reclamação'}</Button>
        <Button variant="outline" onClick={() => aoFechar()}>Cancelar</Button>
      </div>
    </Card>
  )
}

function Prorrogar({ r, aoFechar }: { r: Reclamacao; aoFechar: () => void }) {
  const prorrogar = useProrrogarReclamacao()
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  return (
    <div className="space-y-3 rounded-md border border-border p-4">
      <CampoTextoLongo
        id={`pr-${r.id}`}
        label={`Motivo da prorrogação (+${PRORROGACAO_DIAS} dias, só uma vez)`}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        ajuda="O reclamante deve ser informado do motivo."
      />
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={prorrogar.isPending}
          onClick={() => {
            setErro('')
            prorrogar.mutate({ id: r.id, motivo: motivo.trim() }, { onSuccess: aoFechar, onError: (e) => setErro(e.message) })
          }}
        >
          Prorrogar prazo
        </Button>
        <Button size="sm" variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </div>
  )
}

function Responder({ r, aoFechar }: { r: Reclamacao; aoFechar: () => void }) {
  const responder = useResponderReclamacao()
  const [resposta, setResposta] = useState('')
  const [procedente, setProcedente] = useState<'' | 'sim' | 'nao'>('')
  const [causa, setCausa] = useState('')
  const [medidas, setMedidas] = useState('')
  const [erro, setErro] = useState('')
  return (
    <div className="space-y-3 rounded-md border border-border p-4">
      <CampoTextoLongo id={`rs-${r.id}`} label="Resposta ao reclamante (por escrito)" rows={5} value={resposta} onChange={(e) => setResposta(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoSelect
          id={`pc-${r.id}`}
          label="Decisão"
          vazio="Escolha…"
          value={procedente}
          onChange={(e) => setProcedente(e.target.value as '' | 'sim' | 'nao')}
          opcoes={{ sim: 'Procedente', nao: 'Não procedente' }}
        />
        <div className="sm:col-span-2"><Label>Causa identificada</Label><Input value={causa} onChange={(e) => setCausa(e.target.value)} placeholder="Para o relatório mensal" /></div>
      </div>
      <div><Label>Medidas tomadas</Label><Input value={medidas} onChange={(e) => setMedidas(e.target.value)} placeholder="Correcções ou melhorias" /></div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={responder.isPending}
          onClick={() => {
            setErro('')
            if (!procedente) return setErro('Indique se a reclamação é procedente.')
            responder.mutate(
              { id: r.id, resposta: resposta.trim(), procedente: procedente === 'sim', causa, medidas },
              { onSuccess: aoFechar, onError: (e) => setErro(e.message) },
            )
          }}
        >
          Registar resposta
        </Button>
        <Button size="sm" variant="outline" onClick={aoFechar}>Cancelar</Button>
      </div>
    </div>
  )
}

function LinhaReclamacao({ r, nomes }: { r: Reclamacao; nomes: Map<string, string> }) {
  const { tem, instituicao } = useAuth()
  const [aberta, setAberta] = useState(false)
  const [painel, setPainel] = useState<'' | 'prorrogar' | 'responder'>('')
  const [erroPdf, setErroPdf] = useState('')
  const sit = situacaoPrazo(r)
  const podeEditar = tem('reclamacoes.editar')

  async function pdf(tipo: 'comprovativo' | 'resposta') {
    setErroPdf('')
    try {
      if (tipo === 'comprovativo') await gerarComprovativoReclamacao(instituicao, r)
      else await gerarRespostaReclamacao(instituicao, r)
    } catch (e) {
      setErroPdf(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.')
    }
  }

  return (
    <Card className={cn('p-4', sit === 'fora_prazo' && 'border-destructive/50', sit === 'alerta' && 'border-warning/50')}>
      <button type="button" className="flex w-full flex-wrap items-center gap-3 text-left" onClick={() => setAberta((a) => !a)}>
        <span className="font-mono text-sm">{r.numero}</span>
        <span className="font-semibold">{r.reclamante_nome}</span>
        <Etiqueta className="bg-muted text-foreground">{NOMES_CATEGORIA[r.categoria]}</Etiqueta>
        <Etiqueta className={CORES_PRAZO[sit]}>{textoPrazo(r)}</Etiqueta>
        {r.estado === 'prorrogada' && <Etiqueta className="bg-dourado/15 text-dourado">Prorrogada</Etiqueta>}
        <span className="ml-auto text-xs text-muted-foreground">Recebida {dataCurta(r.recebida_em)} · prazo {dataCurta(r.prazo_resposta)}</span>
        {aberta ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {aberta && (
        <div className="mt-4 space-y-4 text-sm">
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <p><span className="text-muted-foreground">Identificação:</span> {r.reclamante_identificacao}</p>
            <p><span className="text-muted-foreground">Nacionalidade:</span> {r.reclamante_nacionalidade}</p>
            <p><span className="text-muted-foreground">Contacto:</span> {r.reclamante_contacto}</p>
            <p><span className="text-muted-foreground">Endereço:</span> {r.reclamante_endereco}</p>
            <p><span className="text-muted-foreground">Canal:</span> {NOMES_CANAL[r.canal]}</p>
            <p><span className="text-muted-foreground">Recebida:</span> {dataHora(r.recebida_em)}</p>
            <p><span className="text-muted-foreground">Confirmada pelo reclamante:</span> {r.confirmada_pelo_reclamante ? 'Sim' : 'Não'}</p>
            <p><span className="text-muted-foreground">Registada por:</span> {(r.registada_por && nomes.get(r.registada_por)) ?? '—'}</p>
          </div>
          <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3">{r.conteudo}</p>
          {r.prorrogada_em && (
            <p><span className="text-muted-foreground">Prorrogada em {dataCurta(r.prorrogada_em)}:</span> {r.motivo_prorrogacao}</p>
          )}
          {r.estado === 'respondida' && (
            <div className="rounded-md border border-primary/30 bg-primary-soft/30 p-3 space-y-1">
              <p className="font-semibold">
                Resposta de {r.respondida_em ? dataHora(r.respondida_em) : '—'} · {r.procedente ? 'Procedente' : 'Não procedente'}
                {r.respondida_por && nomes.get(r.respondida_por) ? ` · ${nomes.get(r.respondida_por)}` : ''}
              </p>
              <p className="whitespace-pre-wrap">{r.resposta}</p>
              {r.causa && <p><span className="text-muted-foreground">Causa:</span> {r.causa}</p>}
              {r.medidas && <p><span className="text-muted-foreground">Medidas:</span> {r.medidas}</p>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void pdf('comprovativo')}><FileDown size={14} className="mr-1" />Comprovativo</Button>
            {r.estado === 'respondida' && (
              <Button size="sm" variant="outline" onClick={() => void pdf('resposta')}><FileDown size={14} className="mr-1" />Resposta (PDF)</Button>
            )}
            {podeEditar && r.estado !== 'respondida' && (
              <>
                <Button size="sm" onClick={() => setPainel('responder')}>Responder</Button>
                {r.estado === 'registada' && sit !== 'fora_prazo' && (
                  <Button size="sm" variant="outline" onClick={() => setPainel('prorrogar')}><Clock size={14} className="mr-1" />Prorrogar prazo</Button>
                )}
              </>
            )}
          </div>
          {erroPdf && <p className="text-sm text-destructive">{erroPdf}</p>}
          {painel === 'prorrogar' && <Prorrogar r={r} aoFechar={() => setPainel('')} />}
          {painel === 'responder' && <Responder r={r} aoFechar={() => setPainel('')} />}
        </div>
      )}
    </Card>
  )
}

type Filtro = 'pendentes' | 'respondidas' | 'todas'

export default function ReclamacoesPage() {
  const { tem } = useAuth()
  const { data: reclamacoes = [], isLoading, error } = useReclamacoes()
  const { data: nomes = new Map<string, string>() } = useUtilizadores()
  const [nova, setNova] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('pendentes')
  const [procura, setProcura] = useState('')

  const kpis = useMemo(() => {
    const pend = reclamacoes.filter((r) => r.estado !== 'respondida')
    const mes = mesCorrente()
    return {
      pendentes: pend.length,
      alerta: pend.filter((r) => situacaoPrazo(r) === 'alerta').length,
      fora: pend.filter((r) => situacaoPrazo(r) === 'fora_prazo').length,
      respondidasMes: reclamacoes.filter((r) => r.respondida_em?.slice(0, 7) === mes).length,
    }
  }, [reclamacoes])

  const lista = useMemo(() => {
    const t = procura.trim().toLowerCase()
    return reclamacoes
      .filter((r) => (filtro === 'todas' ? true : filtro === 'pendentes' ? r.estado !== 'respondida' : r.estado === 'respondida'))
      .filter((r) => !t || r.numero.toLowerCase().includes(t) || r.reclamante_nome.toLowerCase().includes(t))
      .sort((a, b) => (filtro === 'pendentes' ? a.prazo_resposta.localeCompare(b.prazo_resposta) : 0))
  }, [reclamacoes, filtro, procura])

  return (
    <div className="space-y-5 max-w-5xl">
      <CabecalhoPagina
        titulo="Livro de reclamações"
        descricao="Resposta por escrito em 30 dias, prorrogável uma vez por 10 dias com justificação (Aviso n.º 9/GBM/2020). Os registos não se apagam."
      >
        {tem('reclamacoes.criar') && !nova && (
          <Button onClick={() => setNova(true)}><Plus size={16} className="mr-2" />Nova reclamação</Button>
        )}
      </CabecalhoPagina>

      {!tem('reclamacoes.criar') && (
        <Alerta tipo="info">
          Por regra o serviço de reclamações é autónomo das áreas de negócio: só utilizadores com o perfil
          «Reclamações» registam e respondem. O seu perfil pode consultar o livro e o relatório mensal.
        </Alerta>
      )}

      {error instanceof ReclamacoesSemMigracao && <Alerta>{error.message}</Alerta>}
      {error && !(error instanceof ReclamacoesSemMigracao) && <Alerta>{error.message}</Alerta>}

      {nova && <FormularioReclamacao aoFechar={() => setNova(false)} />}

      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Por responder</p><p className="mt-1 text-2xl font-semibold">{kpis.pendentes}</p></Card>
        <Card className={cn('p-4', kpis.alerta > 0 && 'border-warning/50')}>
          <p className="text-xs text-muted-foreground">Prazo a terminar (≤ {DIAS_ALERTA} dias)</p>
          <p className="mt-1 text-2xl font-semibold text-warning">{kpis.alerta}</p>
        </Card>
        <Card className={cn('p-4', kpis.fora > 0 && 'border-destructive/50')}>
          <p className="text-xs text-muted-foreground">Fora do prazo</p>
          <p className="mt-1 text-2xl font-semibold text-destructive">{kpis.fora}</p>
        </Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Respondidas este mês</p><p className="mt-1 text-2xl font-semibold">{kpis.respondidasMes}</p></Card>
      </div>

      {kpis.fora > 0 && (
        <Alerta>
          <span className="inline-flex items-center gap-2"><AlertTriangle size={16} />Há {kpis.fora} reclamação(ões) com o prazo de resposta ultrapassado.</span>
        </Alerta>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['pendentes', 'respondidas', 'todas'] as Filtro[]).map((f) => (
          <Button key={f} size="sm" variant={filtro === f ? 'default' : 'outline'} onClick={() => setFiltro(f)}>
            {f === 'pendentes' ? 'Por responder' : f === 'respondidas' ? 'Respondidas' : 'Todas'}
          </Button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={procura} onChange={(e) => setProcura(e.target.value)} placeholder="Número ou nome" />
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
      {!isLoading && !error && lista.length === 0 && (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <MessageSquareWarning className="mx-auto mb-2" />
          {filtro === 'pendentes' ? 'Nenhuma reclamação por responder.' : 'Sem reclamações.'}
        </Card>
      )}
      <div className="space-y-3">
        {lista.map((r) => <LinhaReclamacao key={r.id} r={r} nomes={nomes} />)}
      </div>
      <p className="text-xs text-muted-foreground">
        Estados: {Object.values(NOMES_ESTADO_RECLAMACAO).join(' · ')}. O relatório mensal para o Banco de Moçambique está em Relatórios.
      </p>
    </div>
  )
}
