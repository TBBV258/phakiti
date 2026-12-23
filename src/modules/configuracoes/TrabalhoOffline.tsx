// Tolerância offline: horas que a app funciona sem validar conta e licença no servidor.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta } from '@/modules/auth/componentes'
import {
  TOLERANCIA_OFFLINE_MAX,
  TOLERANCIA_OFFLINE_MIN,
  TOLERANCIA_OFFLINE_PADRAO,
  horasToleranciaOffline,
} from '@/offline/tolerancia'

export function TrabalhoOffline() {
  const { instituicao, tem, recarregar } = useAuth()
  const [horas, setHoras] = useState(() => String(horasToleranciaOffline(instituicao)))
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)
  const [aGuardar, setAGuardar] = useState(false)
  if (!instituicao) return null
  const podeEditar = tem('configuracoes.editar')

  async function guardar() {
    setErro('')
    setOk(false)
    const n = Number(horas)
    if (!Number.isInteger(n) || n < TOLERANCIA_OFFLINE_MIN || n > TOLERANCIA_OFFLINE_MAX) {
      return setErro(`Indique um número inteiro de horas entre ${TOLERANCIA_OFFLINE_MIN} e ${TOLERANCIA_OFFLINE_MAX}.`)
    }
    setAGuardar(true)
    const { error } = await supabase
      .from('instituicoes')
      .update({ configuracoes: { ...instituicao!.configuracoes, tolerancia_offline_horas: n } })
      .eq('id', instituicao!.id)
    setAGuardar(false)
    if (error) return setErro(error.message)
    setOk(true)
    await recarregar()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Trabalho sem ligação</CardTitle>
        <CardDescription>
          Sem internet, a app continua a funcionar nos dispositivos registados: consulta o que já foi aberto,
          cria e edita clientes e regista pagamentos com comprovativo, que são enviados quando a ligação volta.
          Aprovar, confirmar pagamentos e renegociar exigem ligação.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="tol-offline">Horas sem validar a conta e a licença</Label>
          <Input
            id="tol-offline"
            type="number"
            min={TOLERANCIA_OFFLINE_MIN}
            max={TOLERANCIA_OFFLINE_MAX}
            value={horas}
            disabled={!podeEditar}
            onChange={(e) => setHoras(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Por omissão {TOLERANCIA_OFFLINE_PADRAO} h. Passado este tempo sem ligação, a app pede para se ligar.
          </p>
        </div>
        {erro && <Alerta>{erro}</Alerta>}
        {ok && <Alerta tipo="sucesso">Guardado.</Alerta>}
        {podeEditar && (
          <Button onClick={() => void guardar()} disabled={aGuardar}>
            {aGuardar ? 'A guardar…' : 'Guardar'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
