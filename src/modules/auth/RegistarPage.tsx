import React from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, Loader2, MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { useAuth } from './contexto'
import { traduzirErro } from './erros'
import { Alerta, AuthLayout, Campo, EcraCarregamento } from './componentes'
import { registarEvento } from '@/lib/estatisticas'
import { VERSAO_LEGAL } from '@/pages/legal/constantes'

// Registo curto: só a conta. Os dados obrigatórios da instituição (NUIT, registo no BM,
// contactos e morada) são preenchidos dentro da app no primeiro login (/boas-vindas).
const esquema = z
  .object({
    nome: z.string().trim().min(2, 'Indique o seu nome.').max(120),
    nomeInstituicao: z.string().trim().min(2, 'Indique o nome da instituição.').max(200),
    email: z.string().trim().min(1, 'Indique o email.').email('Email inválido.'),
    palavraPasse: z.string().min(8, 'Mínimo de 8 caracteres.'),
    confirmar: z.string(),
    aceito: z.literal(true, { error: 'Tem de aceitar os termos para continuar.' }),
  })
  .refine((v) => v.palavraPasse === v.confirmar, { path: ['confirmar'], message: 'As palavras-passe não coincidem.' })

type Entrada = z.input<typeof esquema>
type Saida = z.output<typeof esquema>

const VANTAGENS = ['45 dias grátis, sem cartão', 'Clientes, crédito e cobranças num só lugar', 'Funciona no PC, tablet e telemóvel']

export default function RegistarPage() {
  const { sessao, perfil, carregando } = useAuth()
  const [erro, setErro] = React.useState<string | null>(null)
  const [emailEnviado, setEmailEnviado] = React.useState<string | null>(null)

  const { register, handleSubmit, formState } = useForm<Entrada, unknown, Saida>({ resolver: zodResolver(esquema) })

  if (carregando) return <EcraCarregamento />
  if (sessao) return <Navigate to={perfil ? '/app' : '/boas-vindas'} replace />

  if (emailEnviado) {
    return (
      <AuthLayout titulo="Confirme o seu email">
        <div className="space-y-4 text-sm">
          <div className="flex justify-center">
            <MailCheck size={40} className="text-primary" />
          </div>
          <p>
            A sua conta foi criada. Enviámos uma mensagem para <strong>{emailEnviado}</strong>: abra o link de confirmação
            e entre na plataforma para concluir a configuração da instituição.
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
    const { data, error } = await supabase.auth.signUp({
      email: d.email,
      password: d.palavraPasse,
      options: {
        emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}boas-vindas`,
        // a versão dos termos aceite fica registada na conta
        data: {
          nome: d.nome,
          nome_instituicao: d.nomeInstituicao,
          termos_versao: VERSAO_LEGAL,
          termos_aceites_em: new Date().toISOString(),
        },
      },
    })
    if (error) return setErro(traduzirErro(error))
    if (!(data.user && data.user.identities?.length === 0)) registarEvento('Registo concluído')
    // Sem confirmação de email há sessão imediata: o redireccionamento acima leva a /boas-vindas
    if (data.session) return
    // Email já registado: o Supabase devolve um utilizador sem identidades
    if (data.user && data.user.identities?.length === 0) {
      return setErro('Já existe uma conta com este email. Entre ou recupere a palavra-passe.')
    }
    setEmailEnviado(d.email)
  })

  return (
    <AuthLayout
      titulo="Criar conta no Phakiti"
      etiqueta="Teste gratuito de 45 dias"
      rodape={
        <>
          Já tem conta?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Entrar
          </Link>
        </>
      }
      descricao={
        <span className="mt-1 inline-flex flex-col items-start gap-1 text-left">
          {VANTAGENS.map((v) => (
            <span key={v} className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-primary shrink-0" />
              {v}
            </span>
          ))}
        </span>
      }
    >
      <form onSubmit={registar} className="space-y-4" noValidate>
        {erro && <Alerta>{erro}</Alerta>}
        <Campo
          id="nomeInstituicao"
          label="Nome da instituição *"
          placeholder="Ex.: Crédito Fácil, Lda"
          erro={formState.errors.nomeInstituicao?.message}
          {...register('nomeInstituicao')}
        />
        <Campo
          id="nome"
          label="O seu nome completo *"
          placeholder="Ex.: Ana Macuácua"
          autoComplete="name"
          erro={formState.errors.nome?.message}
          {...register('nome')}
        />
        <Campo
          id="email"
          label="Email *"
          type="email"
          placeholder="nome@instituicao.co.mz"
          autoComplete="email"
          erro={formState.errors.email?.message}
          {...register('email')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id="palavraPasse"
            label="Palavra-passe *"
            type="password"
            autoComplete="new-password"
            erro={formState.errors.palavraPasse?.message}
            {...register('palavraPasse')}
          />
          <Campo
            id="confirmar"
            label="Confirmar *"
            type="password"
            autoComplete="new-password"
            erro={formState.errors.confirmar?.message}
            {...register('confirmar')}
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" {...register('aceito')} />
          <span>
            Li e aceito os{' '}
            <Link to="/termos" target="_blank" rel="noopener" className="text-primary underline-offset-2 hover:underline">
              Termos e Condições
            </Link>{' '}
            e a{' '}
            <Link to="/privacidade" target="_blank" rel="noopener" className="text-primary underline-offset-2 hover:underline">
              Política de Privacidade
            </Link>{' '}
            do Phakiti.
          </span>
        </label>
        {formState.errors.aceito && <p className="text-xs text-destructive">{formState.errors.aceito.message}</p>}
        <Button type="submit" className="h-11 w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
          Criar conta grátis
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Os dados da instituição (NUIT, registo no Banco de Moçambique e contactos) são pedidos no primeiro acesso.
        </p>
      </form>
    </AuthLayout>
  )
}
