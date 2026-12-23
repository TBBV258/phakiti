// Licença da instituição: situação por utilizador e pagamento com comprovativo.
// O pagamento fica "em verificação" até o Super Admin o aprovar; a aprovação
// activa (ou prolonga) a licença dos utilizadores escolhidos.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, LifeBuoy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CabecalhoPagina, CampoSelect } from '@/components/formulario'
import { Alerta } from '@/modules/auth/componentes'
import { useAuth } from '@/modules/auth/contexto'
import { ACCEPT_INPUT, abrirFicheiro } from '@/lib/documentos'
import { situacaoLicenca } from '@/lib/licenca'
import { formatMZN, parseMZN } from '@/lib/money'
import { NOMES_PAPEL, type Licenca } from '@/lib/tipos'
import { cn } from '@/lib/utils'
import {
  CORES_ESTADO_PAGAMENTO_LICENCA,
  NOMES_ESTADO_PAGAMENTO_LICENCA,
  NOMES_METODO_LICENCA,
  useLicencasInstituicao,
  usePagamentosLicenca,
  useSubmeterPagamentoLicenca,
  type LicencaUtilizador,
  type MetodoPagamentoLicenca,
} from './api'
import { formatarData as data, hojeMaputo as hojeISO } from '@/lib/formatos'

function descricaoLicenca(l: LicencaUtilizador): string {
  const s = situacaoLicenca(l as unknown as Licenca)
  if (s.tipo === 'trial') return `Teste até ${data(l.trial_fim)}`
  if (s.tipo === 'activa') return l.fim ? `Activa até ${data(l.fim)}` : 'Activa'
  if (s.tipo === 'suspensa') return 'Suspensa'
  return 'Expirada'
}

function FormPagamento({ licencas, aoTerminar }: { licencas: LicencaUtilizador[]; aoTerminar: (enviado: boolean) => void }) {
  const { instituicao } = useAuth()
  const submeter = useSubmeterPagamentoLicenca(instituicao?.id)
  const [escolhidas, setEscolhidas] = useState<string[]>(() => licencas.filter((l) => l.perfil?.activo !== false).map((l) => l.id))
  const [meses, setMeses] = useState('1')
  const [valor, setValor] = useState('')
  const [metodo, setMetodo] = useState<MetodoPagamentoLicenca>('mpesa')
  const [referencia, setReferencia] = useState('')
  const [dataPagamento, setDataPagamento] = useState(hojeISO)
  const [observacoes, setObservacoes] = useState('')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [erro, setErro] = useState('')

  const alternar = (id: string) => setEscolhidas((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]))

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    let v: string
    try {
      const d = parseMZN(valor)
      if (!d.isFinite() || d.lte(0)) throw new Error()
      v = d.toFixed(2)
    } catch {
      setErro('Indique o valor pago (ex.: 1500,00).')
      return
    }
    if (escolhidas.length === 0) return setErro('Escolha pelo menos um utilizador.')
    if (!ficheiro) return setErro('Anexe o comprovativo (PDF ou fotografia).')
    try {
      await submeter.mutateAsync({
        licencas: escolhidas,
        meses: Number(meses),
        valor: v,
        metodo,
        referencia,
        dataPagamento,
        observacoes,
        ficheiro,
      })
      aoTerminar(true)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar o pagamento.')
    }
  }

  return (
    <Card className="p-4">
      <form className="space-y-4" onSubmit={(e) => void enviar(e)}>
        <div>
          <p className="mb-2 text-sm font-medium">Utilizadores a activar</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {licencas.map((l) => (
              <label key={l.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
                <input type="checkbox" checked={escolhidas.includes(l.id)} onChange={() => alternar(l.id)} />
                <span className="min-w-0">
                  <span className="font-medium">{l.perfil?.nome ?? 'Utilizador'}</span>{' '}
                  <span className="text-xs text-muted-foreground">· {descricaoLicenca(l)}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoSelect
            id="pl-meses"
            label="Período"
            value={meses}
            onChange={(e) => setMeses(e.target.value)}
            opcoes={{ '1': '1 mês', '3': '3 meses', '6': '6 meses', '12': '12 meses' }}
          />
          <div>
            <Label htmlFor="pl-valor">Valor pago (MT)</Label>
            <Input id="pl-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </div>
          <div>
            <Label htmlFor="pl-data">Data do pagamento</Label>
            <Input id="pl-data" type="date" max={hojeISO()} value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
          </div>
          <CampoSelect id="pl-metodo" label="Meio de pagamento" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPagamentoLicenca)} opcoes={NOMES_METODO_LICENCA} />
          <div>
            <Label htmlFor="pl-ref">Referência / ID da transacção</Label>
            <Input id="pl-ref" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ex.: código da mensagem M-Pesa" />
          </div>
          <div>
            <Label htmlFor="pl-ficheiro">Comprovativo</Label>
            <Input id="pl-ficheiro" type="file" accept={ACCEPT_INPUT} onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)} />
          </div>
        </div>
        <div>
          <Label htmlFor="pl-obs">Observações (opcional)</Label>
          <Input id="pl-obs" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
        </div>
        {erro && <Alerta>{erro}</Alerta>}
        <div className="flex gap-2">
          <Button type="submit" disabled={submeter.isPending}>{submeter.isPending ? 'A enviar…' : 'Enviar para verificação'}</Button>
          <Button type="button" variant="outline" onClick={() => aoTerminar(false)}>Cancelar</Button>
        </div>
      </form>
    </Card>
  )
}

export default function LicencaPage() {
  const { instituicao } = useAuth()
  const { data: licencas = [], isLoading, error } = useLicencasInstituicao(instituicao?.id)
  const { data: pagamentos = [] } = usePagamentosLicenca(instituicao?.id)
  const [form, setForm] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erroFicheiro, setErroFicheiro] = useState('')
  const nomes = new Map(licencas.map((l) => [l.id, l.perfil?.nome ?? 'Utilizador']))

  return (
    <div className="max-w-4xl space-y-6">
      <CabecalhoPagina titulo="Licença Phakiti" descricao="Situação das licenças dos utilizadores e pagamentos enviados para verificação.">
        {!form && <Button onClick={() => { setForm(true); setAviso('') }}>Registar pagamento</Button>}
      </CabecalhoPagina>

      {/* TODO(confirmar): preço da licença e dados de pagamento do Phakiti (número M-Pesa, conta bancária) */}
      <Alerta tipo="info">
        Pague pelo meio combinado com o Phakiti e envie aqui o comprovativo. A licença fica activa quando o pagamento for verificado.
        Dúvidas sobre valores ou dados de pagamento: <Link to="/app/suporte" className="font-semibold underline">abra um pedido de suporte</Link>.
      </Alerta>
      {aviso && <Alerta tipo="sucesso">{aviso}</Alerta>}
      {error && <Alerta>{error.message}</Alerta>}

      {form && (
        <FormPagamento
          licencas={licencas}
          aoTerminar={(enviado) => {
            setForm(false)
            if (enviado) setAviso('Pagamento enviado. Fica em verificação até o Phakiti confirmar; a licença é activada nessa altura.')
          }}
        />
      )}

      <Card className="p-4">
        <p className="mb-3 font-semibold">Utilizadores</p>
        {isLoading && <p className="text-sm text-muted-foreground">A carregar…</p>}
        <div className="divide-y divide-border">
          {licencas.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <span className="font-medium">{l.perfil?.nome ?? 'Utilizador'}</span>{' '}
                <span className="text-xs text-muted-foreground">· {l.perfil ? NOMES_PAPEL[l.perfil.papel] : ''}{l.perfil?.activo === false ? ' · conta desactivada' : ''}</span>
              </span>
              <span className="text-muted-foreground">{descricaoLicenca(l)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        <p className="font-semibold">Pagamentos enviados</p>
        {erroFicheiro && <Alerta>{erroFicheiro}</Alerta>}
        {pagamentos.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">Ainda não enviou pagamentos.</Card>}
        {pagamentos.map((p) => (
          <Card key={p.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
            <div className="min-w-0">
              <p className="font-medium">
                {formatMZN(p.valor)} · {p.meses} {p.meses === 1 ? 'mês' : 'meses'} · {NOMES_METODO_LICENCA[p.metodo]}
                {p.referencia ? ` · ref. ${p.referencia}` : ''}
              </p>
              <p className="text-xs text-muted-foreground">
                Pago em {data(p.data_pagamento)} · {p.licencas.map((id) => nomes.get(id) ?? 'Utilizador').join(', ')}
              </p>
              {p.estado === 'rejeitado' && p.motivo_rejeicao && <p className="mt-1 text-xs text-destructive">Motivo: {p.motivo_rejeicao}</p>}
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => abrirFicheiro(p.comprovativo_path).catch((e: Error) => setErroFicheiro(e.message))}>
                <FileText size={14} /> Comprovativo
              </Button>
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CORES_ESTADO_PAGAMENTO_LICENCA[p.estado])}>
                {NOMES_ESTADO_PAGAMENTO_LICENCA[p.estado]}
              </span>
            </div>
          </Card>
        ))}
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <LifeBuoy size={14} /> Precisa de libertar um dispositivo ou tem outro problema? <Link to="/app/suporte" className="underline">Suporte Phakiti</Link>
      </p>
    </div>
  )
}
