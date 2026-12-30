import React from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2, Lock, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { useAuth } from './contexto'
import { traduzirErro } from './erros'
import { Alerta, AuthLayout, Campo, SeloSeguranca } from './componentes'

const esquema = z.object({
  email: z.string().trim().min(1, 'Indique o email.').email('Email inválido.'),
  palavraPasse: z.string().min(1, 'Indique a palavra-passe.'),
})
type Valores = z.infer<typeof esquema>

export default function LoginPage() {
  const { sessao, carregando } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const destino = (location.state as { de?: string } | null)?.de ?? '/app'
  const [erro, setErro] = React.useState<string | null>(null)

  const { register, handleSubmit, formState } = useForm<Valores>({ resolver: zodResolver(esquema) })

  if (!carregando && sessao) return <Navigate to={destino} replace />

  const entrar = handleSubmit(async ({ email, palavraPasse }) => {
    setErro(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password: palavraPasse })
    if (error) return setErro(traduzirErro(error))
    navigate(destino, { replace: true })
  })

  return (
    <AuthLayout
      titulo="Entrar no Phakiti"
      descricao="Aceda ao portal da sua instituição"
      rodape={
        <>
          Ainda não tem conta?{' '}
          <Link to="/registar" className="font-semibold text-primary hover:underline">
            Iniciar teste de 45 dias
          </Link>
          <br />
          <SeloSeguranca />
        </>
      }
    >
      <form onSubmit={entrar} className="space-y-4" noValidate>
        {erro && <Alerta>{erro}</Alerta>}
        <Campo
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="nome@instituicao.co.mz"
          icone={Mail}
          erro={formState.errors.email?.message}
          {...register('email')}
        />
        <Campo
          id="palavraPasse"
          label="Palavra-passe"
          type="password"
          autoComplete="current-password"
          placeholder="Introduza a sua palavra-passe"
          icone={Lock}
          acaoLabel={
            <Link to="/recuperar" className="text-xs font-medium text-primary hover:underline">
              Esqueceu a palavra-passe?
            </Link>
          }
          erro={formState.errors.palavraPasse?.message}
          {...register('palavraPasse')}
        />
        <Button type="submit" className="h-11 w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
          Entrar no portal
        </Button>
      </form>
    </AuthLayout>
  )
}