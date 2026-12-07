import React from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2, MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { supabase } from '@/lib/supabase'
import { useAuth } from './contexto'
import { traduzirErro } from './erros'
import { Alerta, AuthLayout, Campo, EcraCarregamento } from './componentes'
import {
  CHAVE_REGISTO_PENDENTE,
  concluirRegistoInstituicao,
  esquemaInstituicao,
  registoPendente,
} from './registoInstituicao'

const esquemaConta = z
  .object({
    email: z.string().trim().email('Email inválido.'),
    palavraPasse: z.string().min(8, 'Mínimo de 8 caracteres.'),
    confirmar: z.string(),
    aceito: z.literal(true, { errorMap: () => ({ message: 'Tem de aceitar para continuar.' }) }),
  })
  .refine((v) => v.palavraPasse === v.confirmar, { path: ['confirmar'], message: 'As palavras-passe não coincidem.' })

const esquemaCompleto = esquemaInstituicao.and(esquemaConta)

type EntradaCompleta = z.input<typeof esquemaCompleto>
type SaidaCompleta = z.output<typeof esquemaCompleto>
type EntradaInstituicao = z.input<typeof esquemaInstituicao>
type SaidaInstituicao = z.output<typeof esquemaInstituicao>

function CamposInstituicao({
  register,
  erros,
}: {
  // Partilhado pelos dois formulários (tipos de campos diferentes)
  register: any
  erros: Partial<Record<string, { message?: string }>>
}) {
  return (
    <>
      <p className="text-sm font-medium">Instituição</p>
      <Campo id="nomeInstituicao" label="Nome da instituição" erro={erros.nomeInstituicao?.message} {...register('nomeInstituicao')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="nuit" label="NUIT" inputMode="numeric" maxLength={11} erro={erros.nuit?.message} {...register('nuit')} />
        <Campo
          id="nrRegistoBm"
          label="N.º de registo no Banco de Moçambique"
          erro={erros.nrRegistoBm?.message}
          {...register('nrRegistoBm')}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="contacto" label="Contacto (opcional)" type="tel" erro={erros.contacto?.message} {...register('contacto')} />
        <Campo id="morada" label="Morada (opcional)" erro={erros.morada?.message} {...register('morada')} />
      </div>
      <Separator />
      <p className="text-sm font-medium">Administrador</p>
      <Campo id="nomeAdmin" label="O seu nome" autoComplete="name" erro={erros.nomeAdmin?.message} {...register('nomeAdmin')} />
    </>
  )
}

/** Utilizador já autenticado mas sem instituição: só os dados da instituição */
function ConcluirRegisto() {
  const { sessao, recarregar, sair } = useAuth()
  const navigate = useNavigate()
  const [erro, setErro] = React.useState<string | null>(null)
  const pendente = registoPendente(sessao?.user.user_metadata)
  const tentouAuto = React.useRef(false)

  const { register, handleSubmit, formState } = useForm<EntradaInstituicao, unknown, SaidaInstituicao>({
    resolver: zodResolver(esquemaInstituicao),
    defaultValues: pendente ?? { nomeAdmin: (sessao?.user.user_metadata?.nome as string) ?? '' },
  })

  const concluir = React.useCallback(
    async (dados: SaidaInstituicao) => {
      setErro(null)
      try {
        await concluirRegistoInstituicao(dados)
        await recarregar()
        navigate('/dispositivo', { replace: true })
      } catch (e) {
        setErro(traduzirErro(e))
      }
    },
    [navigate, recarregar],
  )

  // Registo feito antes da confirmação do email: conclui automaticamente
  React.useEffect(() => {
    if (pendente && !tentouAuto.current) {
      tentouAuto.current = true
      void concluir(pendente)
    }
  }, [pendente, concluir])

  if (pendente && !erro) return <EcraCarregamento texto="A criar a sua instituição…" />

  return (
    <AuthLayout titulo="Dados da instituição" descricao="Conclua o registo para iniciar o teste de 45 dias." largura="max-w-xl">
      <form onSubmit={handleSubmit(concluir)} className="space-y-4" noValidate>
        {erro && <Alerta>{erro}</Alerta>}
        <CamposInstituicao register={register} erros={formState.errors} />
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
          Criar instituição
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => void sair()}>
          Sair
        </Button>
      </form>
    </AuthLayout>
  )
}

export default function RegistarPage() {
  const { sessao, perfil, carregando } = useAuth()
  const [erro, setErro] = React.useState<string | null>(null)
  const [emailEnviado, setEmailEnviado] = React.useState<string | null>(null)

  const { register, handleSubmit, formState } = useForm<EntradaCompleta, unknown, SaidaCompleta>({
    resolver: zodResolver(esquemaCompleto),
  })

  if (carregando) return <EcraCarregamento />
  if (sessao && perfil) return <Navigate to="/app" replace />
  if (sessao && !perfil) return <ConcluirRegisto />

  if (emailEnviado) {
    return (
      <AuthLayout titulo="Confirme o seu email">
        <div className="space-y-4 text-sm">
          <div className="flex justify-center">
            <MailCheck size={40} className="text-primary" />
          </div>
          <p>
            Enviámos uma mensagem para <strong>{emailEnviado}</strong>. Abra o link de confirmação e depois entre na
            plataforma: a sua instituição será criada automaticamente.
          </p>
          <Button asChild className="w-full">
            <Link to="/login">Ir para Entrar</Link>
          </Button>
        </div>
      </AuthLayout>
    )
  }

  const registar = handleSubmit(async (d) => {
    setErro(null)
    const instituicao = {
      nomeInstituicao: d.nomeInstituicao,
      nuit: d.nuit,
      nrRegistoBm: d.nrRegistoBm,
      contacto: d.contacto,
      morada: d.morada,
      nomeAdmin: d.nomeAdmin,
    }
    const { data, error } = await supabase.auth.signUp({
      email: d.email,
      password: d.palavraPasse,
      options: {
        emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}login`,
        data: { nome: d.nomeAdmin, [CHAVE_REGISTO_PENDENTE]: instituicao },
      },
    })
    if (error) return setErro(traduzirErro(error))

    // Sem confirmação de email: há sessão imediata. O ecrã passa a <ConcluirRegisto />,
    // que cria a instituição a partir do registo pendente guardado em user_metadata.
    if (data.session) return
    // Email já registado: o Supabase devolve um utilizador sem identidades
    if (data.user && data.user.identities?.length === 0) {
      return setErro('Já existe uma conta com este email. Entre ou recupere a palavra-passe.')
    }
    setEmailEnviado(d.email)
  })

  return (
    <AuthLayout
      titulo="Iniciar teste de 45 dias"
      descricao="Crie a conta da sua instituição. Sem cartão de crédito."
      largura="max-w-xl"
    >
      <form onSubmit={registar} className="space-y-4" noValidate>
        {erro && <Alerta>{erro}</Alerta>}
        <CamposInstituicao register={register} erros={formState.errors} />
        <Campo id="email" label="Email" type="email" autoComplete="email" erro={formState.errors.email?.message} {...register('email')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id="palavraPasse"
            label="Palavra-passe"
            type="password"
            autoComplete="new-password"
            erro={formState.errors.palavraPasse?.message}
            {...register('palavraPasse')}
          />
          <Campo
            id="confirmar"
            label="Confirmar palavra-passe"
            type="password"
            autoComplete="new-password"
            erro={formState.errors.confirmar?.message}
            {...register('confirmar')}
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" {...register('aceito')} />
          <span>
            Confirmo que a instituição está registada no Banco de Moçambique e aceito os termos de utilização.
            {/* TODO(confirmar): texto dos termos e política de privacidade com jurista */}
          </span>
        </label>
        {formState.errors.aceito && <p className="text-xs text-destructive">{formState.errors.aceito.message}</p>}
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
          Criar conta e iniciar teste
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Já tem conta?{' '}
          <Link to="/login" className="text-primary hover:underline">
            Entrar
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
