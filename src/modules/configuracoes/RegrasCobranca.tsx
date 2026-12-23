// Regras de cobrança, mora e acordos de pagamento (instituicoes.configuracoes.cobranca).
// Os limites são validados no servidor (guardar_configuracao_cobranca).
import React, { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Decimal, parseMZN } from '@/lib/money'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import { useGuardarConfiguracaoCobranca } from '@/modules/cobranca/api'
import { TAXA_MORA_MAXIMA, lerConfiguracaoCobranca, type ConfiguracaoCobranca } from '@/modules/cobranca/tipos'
import { fraccaoParaCampoPercentagem as percentagem } from '@/lib/formatos'

function Campo({ id, rotulo, ajuda, children }: { id: string; rotulo: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {ajuda && <p className="text-xs text-muted-foreground">{ajuda}</p>}
    </div>
  )
}

export function RegrasCobranca() {
  const { instituicao, tem, recarregar } = useAuth()
  const actual = lerConfiguracaoCobranca(instituicao?.configuracoes)
  const podeEditar = tem('configuracoes.editar')
  const guardar = useGuardarConfiguracaoCobranca()

  const [taxa, setTaxa] = useState(percentagem(actual.taxa_mora_anual))
  const [carencia, setCarencia] = useState(String(actual.dias_carencia))
  const [atencao, setAtencao] = useState(String(actual.limiar_atencao))
  const [risco, setRisco] = useState(String(actual.limiar_risco))
  const [perda, setPerda] = useState(String(actual.limiar_perda))
  const [maxPrestacoes, setMaxPrestacoes] = useState(String(actual.acordo_max_prestacoes))
  const [tolerancia, setTolerancia] = useState(String(actual.acordo_dias_tolerancia))
  const [entrada, setEntrada] = useState(percentagem(actual.acordo_entrada_minima))
  const [erro, setErro] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)

  function inteiro(v: string, nome: string, min: number, max: number) {
    const n = Number(v)
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${nome}: use um número inteiro entre ${min} e ${max}.`)
    return n
  }

  function fraccao(v: string, nome: string, maxPct: number) {
    let d: Decimal
    try { d = parseMZN(v.trim() || '0') } catch { throw new Error(`${nome}: valor inválido.`) }
    if (d.isNaN() || d.lt(0) || d.gt(maxPct)) throw new Error(`${nome}: entre 0% e ${String(maxPct).replace('.', ',')}%.`)
    return d.div(100).toNumber()
  }

  async function submeter(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setGuardado(false)
    try {
      const c: ConfiguracaoCobranca = {
        taxa_mora_anual: fraccao(taxa, 'Taxa de juros de mora', TAXA_MORA_MAXIMA * 100),
        dias_carencia: inteiro(carencia, 'Dias de carência', 0, 30),
        limiar_atencao: inteiro(atencao, 'Classe atenção', 1, 1095),
        limiar_risco: inteiro(risco, 'Classe risco', 1, 1095),
        limiar_perda: inteiro(perda, 'Classe perda provável', 1, 1095),
        acordo_max_prestacoes: inteiro(maxPrestacoes, 'Máximo de prestações', 1, 60),
        acordo_dias_tolerancia: inteiro(tolerancia, 'Tolerância', 0, 30),
        acordo_entrada_minima: fraccao(entrada, 'Entrada mínima', 90),
      }
      if (!(c.limiar_atencao < c.limiar_risco && c.limiar_risco < c.limiar_perda)) {
        throw new Error('Os dias das classes têm de crescer: atenção < risco < perda provável.')
      }
      await guardar.mutateAsync(c)
      await recarregar()
      setGuardado(true)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível guardar.')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Cobrança, mora e acordos</CardTitle>
        <CardDescription>
          Regras usadas no cálculo diário dos atrasos, na classe de risco e nos acordos de pagamento.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void submeter(e)} className="space-y-6">
          <fieldset disabled={!podeEditar} className="space-y-3">
            <legend className="mb-1 text-sm font-semibold">Juros de mora</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="taxa-mora" rotulo="Taxa anual de juros de mora (%)" ajuda="Máximo 2%. Deixe 0 para não cobrar mora.">
                <Input id="taxa-mora" inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} />
              </Campo>
              <Campo id="carencia" rotulo="Dias de carência" ajuda="Pagamentos feitos até estes dias depois do vencimento não pagam mora.">
                <Input id="carencia" type="number" min={0} max={30} value={carencia} onChange={(e) => setCarencia(e.target.value)} />
              </Campo>
            </div>
            <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
              Cálculo do Código de Conduta do Banco de Moçambique (Aviso n.º 8/GBM/2021): mora = prestação vencida e não
              paga × taxa × dias de atraso ÷ 365, contada a partir do dia seguinte ao vencimento. A mora total de um crédito
              não passa do capital concedido e não há outros encargos por atraso.
              {/* TODO(confirmar): vigência do Aviso n.º 8/GBM/2021 e aplicação à instituição */}
            </p>
          </fieldset>

          <fieldset disabled={!podeEditar} className="space-y-3">
            <legend className="mb-1 text-sm font-semibold">Classes de risco (dias de atraso)</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <Campo id="l-atencao" rotulo="Atenção a partir de">
                <Input id="l-atencao" type="number" min={1} value={atencao} onChange={(e) => setAtencao(e.target.value)} />
              </Campo>
              <Campo id="l-risco" rotulo="Risco a partir de">
                <Input id="l-risco" type="number" min={2} value={risco} onChange={(e) => setRisco(e.target.value)} />
              </Campo>
              <Campo id="l-perda" rotulo="Perda provável a partir de">
                <Input id="l-perda" type="number" min={3} value={perda} onChange={(e) => setPerda(e.target.value)} />
              </Campo>
            </div>
            <p className="text-xs text-muted-foreground">
              Por omissão: 1, 31 e 91 dias. O crédito conta como vencido a partir de 1 dia de atraso e em incumprimento
              acima de 90 dias (Aviso n.º 16/GBM/2013).
              {/* TODO(confirmar): classes e limiares exigidos à instituição */}
            </p>
          </fieldset>

          <fieldset disabled={!podeEditar} className="space-y-3">
            <legend className="mb-1 text-sm font-semibold">Acordos de pagamento</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <Campo id="a-max" rotulo="Máximo de prestações">
                <Input id="a-max" type="number" min={1} max={60} value={maxPrestacoes} onChange={(e) => setMaxPrestacoes(e.target.value)} />
              </Campo>
              <Campo id="a-tol" rotulo="Tolerância (dias)" ajuda="Atraso permitido antes de o acordo ficar incumprido.">
                <Input id="a-tol" type="number" min={0} max={30} value={tolerancia} onChange={(e) => setTolerancia(e.target.value)} />
              </Campo>
              <Campo id="a-entrada" rotulo="Entrada mínima (% do atraso)">
                <Input id="a-entrada" inputMode="decimal" value={entrada} onChange={(e) => setEntrada(e.target.value)} />
              </Campo>
            </div>
          </fieldset>

          {erro && <Alerta>{erro}</Alerta>}
          {guardado && <Alerta tipo="sucesso">Regras de cobrança guardadas. Aplicam-se a partir do próximo cálculo.</Alerta>}
          {podeEditar ? (
            <Button type="submit" disabled={guardar.isPending}>
              {guardar.isPending && <Loader2 size={16} className="mr-2 animate-spin" />}
              Guardar regras de cobrança
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">Só o administrador pode alterar estas regras.</p>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
