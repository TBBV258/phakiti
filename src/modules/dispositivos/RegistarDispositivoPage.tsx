import React from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Clock, Loader2, Monitor, Smartphone, Tablet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { detectarTipo, nomeSugerido, obterChaveLocal, registarDispositivo, type ResultadoRegisto } from '@/lib/dispositivo'
import { NOMES_TIPO_DISPOSITIVO, type TipoDispositivo } from '@/lib/tipos'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta, AuthLayout, Campo, EcraCarregamento } from '@/modules/auth/componentes'

const ICONES: Record<TipoDispositivo, React.ComponentType<{ size?: number }>> = {
  pc: Monitor,
  telemovel: Smartphone,
  tablet: Tablet,
}

export default function RegistarDispositivoPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const destino = (useLocation().state as { de?: string } | null)?.de ?? '/app'

  const [tipo, setTipo] = React.useState<TipoDispositivo>(() => detectarTipo())
  const [nome, setNome] = React.useState(() => nomeSugerido(detectarTipo()))
  const [aEnviar, setAEnviar] = React.useState(false)
  const [resultado, setResultado] = React.useState<ResultadoRegisto | null>(null)
  const [verificandoChave, setVerificandoChave] = React.useState(true)
  const tentouAuto = React.useRef(false)

  const enviar = React.useCallback(
    async (t: TipoDispositivo, n: string) => {
      setAEnviar(true)
      const r = await registarDispositivo(t, n.trim())
      setResultado(r)
      if (r.estado === 'activo') {
        // Novo token com o claim device_id (Auth Hook) e estado actualizado
        await supabase.auth.refreshSession()
        await auth.recarregar()
        navigate(destino, { replace: true })
        return
      }
      setAEnviar(false)
    },
    [auth, destino, navigate],
  )

  // Dispositivo já conhecido (chave local): valida automaticamente nesta sessão
  React.useEffect(() => {
    if (tentouAuto.current || auth.carregando || !auth.sessao) return
    tentouAuto.current = true
    void obterChaveLocal().then((chave) => {
      setVerificandoChave(false)
      if (chave?.tipo && chave.nome) {
        setTipo(chave.tipo)
        setNome(chave.nome)
        void enviar(chave.tipo, chave.nome)
      }
    })
  }, [auth.carregando, auth.sessao, enviar])

  if (auth.carregando) return <EcraCarregamento />
  if (!auth.sessao) return <Navigate to="/login" replace />
  if (!auth.perfil) return <Navigate to="/boas-vindas" replace />
  if (auth.estadoDispositivo === 'activo' && !aEnviar) return <Navigate to={destino} replace />
  if (verificandoChave) return <EcraCarregamento texto="A verificar este dispositivo…" />

  if (resultado?.estado === 'pendente') {
    return (
      <AuthLayout titulo="A aguardar aprovação">
        <div className="space-y-4 text-sm">
          <div className="flex justify-center">
            <Clock size={40} className="text-warning" />
          </div>
          <p>
            O dispositivo <strong>{nome}</strong> foi registado e aguarda a aprovação do administrador da instituição.
          </p>
          <Button className="w-full" disabled={aEnviar} onClick={() => void enviar(tipo, nome)}>
            {aEnviar && <Loader2 size={16} className="mr-2 animate-spin" />}
            Verificar novamente
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => void auth.sair()}>
            Sair
          </Button>
        </div>
      </AuthLayout>
    )
  }

  const bloqueado = resultado?.estado === 'sem_vaga' || resultado?.estado === 'revogado'

  return (
    <AuthLayout
      titulo="Registar este dispositivo"
      descricao="Cada utilizador pode usar 1 PC, 2 telemóveis e 1 tablet. Fora destes dispositivos não há acesso."
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (nome.trim()) void enviar(tipo, nome)
        }}
      >
        {resultado && 'erro' in resultado && <Alerta>{resultado.erro}</Alerta>}

        <fieldset className="space-y-2" disabled={aEnviar}>
          <legend className="text-sm font-medium mb-2">Tipo de dispositivo</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(ICONES) as TipoDispositivo[]).map((t) => {
              const Icone = ICONES[t]
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTipo(t)
                    setNome(nomeSugerido(t))
                  }}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-lg border p-3 text-sm transition-colors',
                    tipo === t ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
                  )}
                  aria-pressed={tipo === t}
                >
                  <Icone size={22} />
                  {NOMES_TIPO_DISPOSITIVO[t]}
                </button>
              )
            })}
          </div>
        </fieldset>

        <Campo
          id="nomeDispositivo"
          label="Nome do dispositivo"
          value={nome}
          maxLength={80}
          onChange={(e) => setNome(e.target.value)}
          ajuda='Ex.: "PC do escritório", "Telemóvel pessoal".'
          disabled={aEnviar}
        />

        <Button type="submit" className="w-full" disabled={aEnviar || !nome.trim()}>
          {aEnviar && <Loader2 size={16} className="mr-2 animate-spin" />}
          {bloqueado ? 'Tentar novamente' : 'Registar dispositivo'}
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => void auth.sair()}>
          Sair
        </Button>
      </form>
    </AuthLayout>
  )
}
