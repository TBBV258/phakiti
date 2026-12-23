import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAuth } from './contexto'
import { Alerta, AuthLayout, EcraCarregamento } from './componentes'
import { FormAlterarPalavraPasse } from './FormAlterarPalavraPasse'

/** Destino do link de recuperação (o Supabase abre uma sessão de recuperação) */
export default function NovaPalavraPassePage() {
  const { sessao, carregando } = useAuth()
  const navigate = useNavigate()

  if (carregando) return <EcraCarregamento />

  return (
    <AuthLayout titulo="Nova palavra-passe" descricao="Defina a nova palavra-passe da sua conta.">
      {sessao ? (
        <FormAlterarPalavraPasse aoConcluir={() => setTimeout(() => navigate('/app', { replace: true }), 1200)} />
      ) : (
        <div className="space-y-4">
          <Alerta>O link é inválido ou expirou. Peça um novo link de recuperação.</Alerta>
          <Button asChild variant="outline" className="w-full">
            <Link to="/recuperar">Pedir novo link</Link>
          </Button>
        </div>
      )}
    </AuthLayout>
  )
}
