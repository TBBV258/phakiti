// Consulta da auditoria: quem alterou o quê, quando, em que dispositivo, antes e depois.
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, FileDown, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CampoSelect } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { useUtilizadores } from '@/modules/cobranca/api'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { exportarExcel, exportarPdf, type Relatorio } from './modelo'
import type { Periodo } from './dados'

interface Registo {
  id: number
  user_id: string | null
  device_id: string | null
  tabela: string
  registo_id: string | null
  accao: string
  antes: Record<string, unknown> | null
  depois: Record<string, unknown> | null
  criado_em: string
}

const LIMITE = 500

const NOMES_TABELA: Record<string, string> = {
  clientes: 'Clientes',
  cliente_documentos: 'Documentos de clientes',
  cliente_referencias: 'Referências',
  grupos: 'Grupos',
  grupo_membros: 'Membros de grupos',
  produtos_credito: 'Produtos',
  emprestimos: 'Empréstimos',
  emprestimo_aprovacoes: 'Aprovações',
  prestacoes: 'Prestações',
  garantias: 'Garantias',
  pagamentos: 'Pagamentos',
  pagamento_alocacoes: 'Imputação de pagamentos',
  recibos: 'Recibos',
  renegociacoes: 'Renegociações',
  cobrancas: 'Cobranças',
  cobranca_contactos: 'Contactos de cobrança',
  acordos_pagamento: 'Acordos de pagamento',
  acordo_prestacoes: 'Prestações de acordos',
  reclamacoes: 'Reclamações',
  perfis: 'Utilizadores',
  instituicoes: 'Instituição',
  dispositivos: 'Dispositivos',
  licencas: 'Licenças',
}

const NOMES_ACCAO: Record<string, string> = { INSERT: 'Criação', UPDATE: 'Alteração', DELETE: 'Eliminação' }

/** Campos que mudaram entre antes e depois (ignora carimbos de actualização) */
function camposAlterados(r: Registo): string[] {
  if (!r.antes || !r.depois) return Object.keys(r.depois ?? r.antes ?? {})
  return Object.keys(r.depois).filter(
    (k) => k !== 'actualizado_em' && JSON.stringify(r.antes?.[k]) !== JSON.stringify(r.depois?.[k]),
  )
}

const mostrar = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

function hojeMenos(dias: number) {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Detalhe({ r }: { r: Registo }) {
  const chaves = r.accao === 'UPDATE' ? camposAlterados(r) : Object.keys(r.depois ?? r.antes ?? {})
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-left text-muted-foreground">
          <tr><th className="py-1 pr-3 font-medium">Campo</th><th className="py-1 pr-3 font-medium">Antes</th><th className="py-1 font-medium">Depois</th></tr>
        </thead>
        <tbody className="divide-y font-mono">
          {chaves.map((k) => (
            <tr key={k}>
              <td className="py-1 pr-3 font-sans">{k}</td>
              <td className="py-1 pr-3 break-all text-destructive/80">{mostrar(r.antes?.[k])}</td>
              <td className="py-1 break-all text-primary">{mostrar(r.depois?.[k])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Auditoria() {
  const { instituicao } = useAuth()
  const { data: nomes = new Map<string, string>() } = useUtilizadores()
  const [periodo, setPeriodo] = useState<Periodo>({ desde: hojeMenos(7), ate: hojeMenos(0) })
  const [tabela, setTabela] = useState('')
  const [utilizador, setUtilizador] = useState('')
  const [registo, setRegisto] = useState('')
  const [aberto, setAberto] = useState<number | null>(null)
  const [erroExp, setErroExp] = useState('')

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['auditoria', periodo, tabela, utilizador, registo],
    queryFn: async (): Promise<Registo[]> => {
      const fim = new Date(`${periodo.ate}T00:00:00`)
      fim.setDate(fim.getDate() + 1)
      let q = supabase
        .from('auditoria')
        .select('id, user_id, device_id, tabela, registo_id, accao, antes, depois, criado_em')
        .gte('criado_em', new Date(`${periodo.desde}T00:00:00`).toISOString())
        .lt('criado_em', fim.toISOString())
        .order('criado_em', { ascending: false })
        .limit(LIMITE)
      if (tabela) q = q.eq('tabela', tabela)
      if (utilizador) q = q.eq('user_id', utilizador)
      if (registo.trim()) q = q.eq('registo_id', registo.trim())
      const { data, error } = await q
      if (error) throw erroBD(error)
      return data as Registo[]
    },
  })

  const opcoesUtilizador = useMemo(() => [...nomes.entries()].map(([id, n]) => [id, n] as [string, string]), [nomes])

  function comoRelatorio(): Relatorio {
    return {
      titulo: 'Registo de auditoria',
      subtitulo: `${new Date(`${periodo.desde}T00:00:00`).toLocaleDateString('pt-MZ')} a ${new Date(`${periodo.ate}T00:00:00`).toLocaleDateString('pt-MZ')}${tabela ? ` · ${NOMES_TABELA[tabela] ?? tabela}` : ''}`,
      ficheiro: `Auditoria-${periodo.desde}-${periodo.ate}`,
      resumo: [['Registos', String(data.length) + (data.length === LIMITE ? ` (limite de ${LIMITE})` : '')]],
      seccoes: [
        {
          titulo: 'Alterações',
          colunas: [
            { titulo: 'Data e hora', tipo: 'datahora', largura: 26 },
            { titulo: 'Utilizador', largura: 30 },
            { titulo: 'Tabela', largura: 28 },
            { titulo: 'Acção', largura: 18 },
            { titulo: 'Registo', largura: 30 },
            { titulo: 'Campos alterados', largura: 60 },
          ],
          linhas: data.map((r) => [
            r.criado_em,
            r.user_id ? (nomes.get(r.user_id) ?? r.user_id.slice(0, 8)) : 'Sistema',
            NOMES_TABELA[r.tabela] ?? r.tabela,
            NOMES_ACCAO[r.accao] ?? r.accao,
            r.registo_id ?? '',
            r.accao === 'UPDATE' ? camposAlterados(r).join(', ') : '',
          ]),
          vazio: 'Sem registos.',
        },
      ],
    }
  }

  async function exportar(tipo: 'pdf' | 'excel') {
    setErroExp('')
    try {
      if (tipo === 'pdf') await exportarPdf(comoRelatorio(), instituicao)
      else await exportarExcel(comoRelatorio())
    } catch (e) {
      setErroExp(e instanceof Error ? e.message : 'Não foi possível exportar.')
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div><Label>Desde</Label><Input type="date" value={periodo.desde} onChange={(e) => setPeriodo((p) => ({ ...p, desde: e.target.value }))} /></div>
          <div><Label>Até</Label><Input type="date" value={periodo.ate} onChange={(e) => setPeriodo((p) => ({ ...p, ate: e.target.value }))} /></div>
          <CampoSelect id="aud-tabela" label="Área" vazio="Todas" value={tabela} onChange={(e) => setTabela(e.target.value)} opcoes={NOMES_TABELA} />
          <CampoSelect id="aud-user" label="Utilizador" vazio="Todos" value={utilizador} onChange={(e) => setUtilizador(e.target.value)} opcoes={opcoesUtilizador} />
          <div><Label>Id do registo</Label><Input value={registo} onChange={(e) => setRegisto(e.target.value)} placeholder="Opcional" /></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={!data.length} onClick={() => void exportar('pdf')}><FileDown size={14} className="mr-1" />PDF</Button>
          <Button size="sm" variant="outline" disabled={!data.length} onClick={() => void exportar('excel')}><FileSpreadsheet size={14} className="mr-1" />Excel</Button>
          <span className="text-xs text-muted-foreground">
            {data.length} registo(s){data.length === LIMITE ? ` — mostra só os ${LIMITE} mais recentes; reduza o período` : ''}. O registo de auditoria não pode ser alterado nem apagado.
          </span>
        </div>
        {erroExp && <p className="mt-2 text-sm text-destructive">{erroExp}</p>}
      </Card>

      {error && <Alerta>{error.message}</Alerta>}
      {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}

      <div className="space-y-2">
        {data.map((r) => {
          const campos = r.accao === 'UPDATE' ? camposAlterados(r) : []
          return (
            <Card key={r.id} className="p-3 text-sm">
              <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left" onClick={() => setAberto((a) => (a === r.id ? null : r.id))}>
                <span className="font-mono text-xs text-muted-foreground">{new Date(r.criado_em).toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'medium' })}</span>
                <span className="font-semibold">{NOMES_ACCAO[r.accao] ?? r.accao}</span>
                <span>{NOMES_TABELA[r.tabela] ?? r.tabela}</span>
                <span className="text-muted-foreground">{r.user_id ? (nomes.get(r.user_id) ?? 'Utilizador inactivo') : 'Sistema'}</span>
                {campos.length > 0 && <span className="text-xs text-muted-foreground truncate max-w-xs">{campos.join(', ')}</span>}
                <span className="ml-auto">{aberto === r.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
              </button>
              {aberto === r.id && (
                <>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Registo {r.registo_id ?? '—'} · dispositivo {r.device_id ? r.device_id.slice(0, 8) : '—'}
                  </p>
                  <Detalhe r={r} />
                </>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
