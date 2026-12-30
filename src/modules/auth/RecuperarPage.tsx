import React from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { traduzirErro } from './erros'
import { Alerta, AuthLayout, Campo } from './componentes'

const esquema = z.object({ email: z.string().trim().min(1, 'Indique o email.').email('Email inválido.') })
type Valores = z.infer<typeof esquema>

export default function RecuperarPage() {
  const [erro, setErro] = React.useState<string | null>(null)
  const [enviado, setEnviado] = React.useState(false)
  const { register, handleSubmit, formState } = useForm<Valores>({ resolver: zodResolver(esquema) })

  const enviar = handleSubmit(async ({ email }) => {
    setErro(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}nova-palavra-passe`,
    })
    if (error) return setErro(traduzirErro(error))
    setEnviado(true)
  })

  return (
    <AuthLayout titulo="Recuperar palavra-passe" descricao="Enviamos um link para definir uma nova palavra-passe.">
      {enviado ? (
        <div className="space-y-4">
          <Alerta tipo="sucesso">Se existir uma conta com este email, receberá a mensagem em instantes.</Alerta>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login">Voltar a Entrar</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4" noValidate>
          {erro && <Alerta>{erro}</Alerta>}
          <Campo id="email" label="Email" type="email" autoComplete="email" erro={formState.errors.email?.message} {...register('email')} />
          <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
            Enviar link
          </Button>
          <p className="text-center text-sm">
            <Link to="/login" className="text-primary hover:underline">
              Voltar a Entrar
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  )
}
