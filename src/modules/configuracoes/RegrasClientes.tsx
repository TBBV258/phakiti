// Regras de clientes e grupos configuráveis por instituição (instituicoes.configuracoes)
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { erroBD } from '@/lib/erros-bd'
import { parseMZN, formatMZN } from '@/lib/money'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta, Campo } from '@/modules/auth/componentes'
import { NOMES_DOCUMENTO_CLIENTE, type TipoDocumentoCliente } from '@/modules/clientes/tipos'
import { GRUPO_MIN_MEMBROS_PADRAO } from '@/modules/grupos/tipos'

const PADRAO_OBRIGATORIOS: TipoDocumentoCliente[] = ['bi', 'nuit', 'declaracao_bairro']
// registo criminal é gerido pelo limite; "outro" não faz sentido como obrigatório
const SELECCIONAVEIS = (Object.keys(NOMES_DOCUMENTO_CLIENTE) as TipoDocumentoCliente[]).filter(
  (t) => t !== 'registo_criminal' && t !== 'outro',
)

export function RegrasClientes() {
  const { instituicao, tem, recarregar } = useAuth()
  const cfg = instituicao?.configuracoes ?? {}
  const podeEditar = tem('configuracoes.editar')

  const [limite, setLimite] = useState(() => {
    const v = cfg.limite_registo_criminal
    return v === undefined || v === null || v === '' ? '' : String(v).replace('.', ',')
  })
  const [minMembros, setMinMembros] = useState(String(cfg.grupo_min_membros ?? GRUPO_MIN_MEMBROS_PADRAO))
  const [obrigatorios, setObrigatorios] = useState<TipoDocumentoCliente[]>(
    Array.isArray(cfg.documentos_obrigatorios) ? (cfg.documentos_obrigatorios as TipoDocumentoCliente[]) : PADRAO_OBRIGATORIOS,
  )
  const [erroLocal, setErroLocal] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)

  const guardar = useMutation({
    mutationFn: async (novas: Record<string, unknown>) => {
      const { error } = await supabase
        .from('instituicoes')
        .update({ configuracoes: { ...instituicao!.configuracoes, ...novas } })
        .eq('id', instituicao!.id)
      if (error) throw erroBD(error)
    },
    onSuccess: async () => {
      setGuardado(true)
      await recarregar()
    },
  })

  function submeter(e: React.FormEvent) {
    e.preventDefault()
    setErroLocal(null)
    setGuardado(false)
    let limiteValor: string | null = null
    if (limite.trim()) {
      try {
        const d = parseMZN(limite)
        if (d.isNaN() || d.isNegative()) throw new Error()
        limiteValor = d.toFixed(2)
      } catch {
        return setErroLocal('Limite inválido (ex.: 50 000,00).')
      }
    }
    const min = Number(minMembros)
    if (!Number.isInteger(min) || min < 2 || min > 100) return setErroLocal('O mínimo de membros deve estar entre 2 e 100.')
    guardar.mutate({
      // guardado como texto para não perder precisão (lido como numeric na base)
      limite_registo_criminal: limiteValor,
      grupo_min_membros: min,
      documentos_obrigatorios: obrigatorios,
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Clientes e grupos</CardTitle>
        <CardDescription>
          Documentos exigidos a cada cliente e regras dos grupos solidários.{' '}
          {/* TODO(confirmar): valores de referência legais; cada instituição define os seus */}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submeter} className="space-y-5">
          <fieldset className="space-y-2" disabled={!podeEditar}>
            <legend className="text-sm font-medium mb-1">Documentos obrigatórios para todos os clientes</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SELECCIONAVEIS.map((t) => (
                <label key={t} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={obrigatorios.includes(t)}
                    onChange={(e) =>
                      setObrigatorios((o) => (e.target.checked ? [...o, t] : o.filter((x) => x !== t)))
                    }
                  />
                  {NOMES_DOCUMENTO_CLIENTE[t]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="limite_rc"
              label="Exigir registo criminal acima de (MT)"
              inputMode="decimal"
              placeholder="Ex.: 50 000,00 (vazio = nunca)"
              value={limite}
              disabled={!podeEditar}
              onChange={(e) => setLimite(e.target.value)}
              ajuda={
                cfg.limite_registo_criminal
                  ? `Actual: ${formatMZN(String(cfg.limite_registo_criminal))}`
                  : 'Actualmente não é exigido.'
              }
            />
            <Campo
              id="grupo_min"
              type="number"
              min={2}
              max={100}
              label="Mínimo de membros por grupo"
              value={minMembros}
              disabled={!podeEditar}
              onChange={(e) => setMinMembros(e.target.value)}
            />
          </div>

          {erroLocal && <Alerta>{erroLocal}</Alerta>}
          {guardar.error && <Alerta>{guardar.error.message}</Alerta>}
          {guardado && <Alerta tipo="sucesso">Regras guardadas.</Alerta>}

          {podeEditar && (
            <div className="flex justify-end">
              <Button type="submit" disabled={guardar.isPending}>
                {guardar.isPending && <Loader2 size={16} className="mr-2 animate-spin" />}
                Guardar regras
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
