import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { traduzirErro } from './erros'
import { Alerta, Campo } from './componentes'

const esquema = z
  .object({
    palavraPasse: z.string().min(8, 'Mínimo de 8 caracteres.'),
    confirmar: z.string(),
  })
  .refine((v) => v.palavraPasse === v.confirmar, { path: ['confirmar'], message: 'As palavras-passe não coincidem.' })
type Valores = z.infer<typeof esquema>

export function FormAlterarPalavraPasse({ aoConcluir, textoBotao = 'Guardar palavra-passe' }: { aoConcluir?: () => void; textoBotao?: string }) {
  const [erro, setErro] = React.useState<string | null>(null)
  const [ok, setOk] = React.useState(false)
  const { register, handleSubmit, formState, reset } = useForm<Valores>({ resolver: zodResolver(esquema) })

  const guardar = handleSubmit(async ({ palavraPasse }) => {
    setErro(null)
    setOk(false)
    const { error } = await supabase.auth.updateUser({ password: palavraPasse })
    if (error) return setErro(traduzirErro(error))
    reset()
    setOk(true)
    aoConcluir?.()
  })

  return (
    <form onSubmit={guardar} className="space-y-4" noValidate>
      {erro && <Alerta>{erro}</Alerta>}
      {ok && <Alerta tipo="sucesso">Palavra-passe alterada.</Alerta>}
      <Campo
        id="novaPalavraPasse"
        label="Nova palavra-passe"
        type="password"
        autoComplete="new-password"
        erro={formState.errors.palavraPasse?.message}
        {...register('palavraPasse')}
      />
      <Campo
        id="confirmarPalavraPasse"
        label="Confirmar palavra-passe"
        type="password"
        autoComplete="new-password"
        erro={formState.errors.confirmar?.message}
        {...register('confirmar')}
      />
      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
        {textoBotao}
      </Button>
    </form>
  )
}
