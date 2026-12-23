// Primeiro acesso: o utilizador já tem conta mas ainda não tem instituição.
// Preenche aqui, dentro da app, os dados obrigatórios; só depois entra na plataforma.
import React from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, Check, Loader2, LogOut, MapPin, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CampoSelect } from '@/components/formulario'
import { cn } from '@/lib/utils'
import { AlternarTema } from '@/components/tema'
import { useAuth } from '@/modules/auth/contexto'
import { Alerta, Campo, EcraCarregamento, Logo } from '@/modules/auth/componentes'
import { traduzirErro } from '@/modules/auth/erros'
import {
  concluirRegistoInstituicao,
  esquemaInstituicao,
  moradaCompleta,
  normalizarContacto,
  valoresIniciais,
  type DadosInstituicao,
  type EntradaInstituicao,
} from '@/modules/auth/registoInstituicao'
import { PROVINCIAS } from '@/modules/clientes/tipos'

const PASSOS = [
  { titulo: 'Instituição', icone: Building2, campos: ['nomeInstituicao', 'nuit', 'nrRegistoBm'] },
  { titulo: 'Contactos e morada', icone: MapPin, campos: ['contacto', 'provincia', 'cidade', 'endereco'] },
  { titulo: 'Confirmação', icone: ShieldCheck, campos: ['nomeAdmin'] },
] as const

function Passos({ actual }: { actual: number }) {
  return (
    <ol className="flex items-center gap-2 mb-6" aria-label="Progresso">
      {PASSOS.map((p, i) => {
        const feito = i < actual
        const activo = i === actual
        return (
          <li key={p.titulo} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium',
                feito && 'border-primary bg-primary text-primary-foreground',
                activo && 'border-primary text-primary',
                !feito && !activo && 'text-muted-foreground',
              )}
              aria-current={activo ? 'step' : undefined}
            >
              {feito ? <Check size={16} /> : i + 1}
            </span>
            <span className={cn('hidden text-sm sm:inline', activo ? 'font-medium' : 'text-muted-foreground')}>{p.titulo}</span>
            {i < PASSOS.length - 1 && <span className={cn('h-px flex-1', feito ? 'bg-primary' : 'bg-border')} />}
          </li>
        )
      })}
    </ol>
  )
}

export default function BoasVindasPage() {
  const { sessao, perfil, carregando, recarregar, sair } = useAuth()
  const navigate = useNavigate()
  const [passo, setPasso] = React.useState(0)
  const [declaro, setDeclaro] = React.useState(false)
  const [erro, setErro] = React.useState<string | null>(null)

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<EntradaInstituicao, unknown, DadosInstituicao>({
    resolver: zodResolver(esquemaInstituicao),
    defaultValues: valoresIniciais(sessao?.user.user_metadata),
    mode: 'onTouched',
  })

  if (carregando) return <EcraCarregamento />
  if (!sessao) return <Navigate to="/login" replace state={{ de: '/boas-vindas' }} />
  if (perfil) return <Navigate to="/app" replace />

  async function seguinte() {
    const ok = await trigger([...PASSOS[passo].campos])
    if (ok) setPasso((p) => p + 1)
  }

  const concluir = handleSubmit(async (dados) => {
    setErro(null)
    if (!declaro) return setErro('Confirme a declaração para concluir.')
    try {
      await concluirRegistoInstituicao(dados)
      await recarregar()
      navigate('/dispositivo', { replace: true })
    } catch (e) {
      setErro(traduzirErro(e))
    }
  })

  const v = getValues()
  const Icone = PASSOS[passo].icone

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Logo />
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-muted-foreground sm:inline">{sessao.user.email}</span>
            <AlternarTema />
            <Button variant="ghost" size="sm" onClick={() => void sair()}>
              <LogOut size={16} className="mr-2" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">
            Bem-vindo(a){v.nomeAdmin ? `, ${v.nomeAdmin.split(' ')[0]}` : ''}!
          </h1>
          <p className="text-sm text-muted-foreground">
            Antes de começar, complete os dados obrigatórios da instituição. O teste de 45 dias começa quando concluir.
          </p>
        </div>

        <Passos actual={passo} />

        <form
          noValidate
          onSubmit={(e) => {
            // Enter num passo intermédio avança em vez de submeter tudo
            if (passo < PASSOS.length - 1) {
              e.preventDefault()
              void seguinte()
            } else void concluir(e)
          }}
        >
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Icone size={18} className="text-primary" />
                {PASSOS[passo].titulo}
              </CardTitle>
              <CardDescription>
                {passo === 0 && 'Identificação legal da instituição de microcrédito.'}
                {passo === 1 && 'Como os clientes e o Phakiti podem contactar a instituição.'}
                {passo === 2 && 'Reveja os dados e confirme. Será o administrador da instituição.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Os três passos ficam montados para o formulário manter os valores */}
              <div className={cn('space-y-4', passo !== 0 && 'hidden')}>
                <Campo
                  id="nomeInstituicao"
                  label="Nome da instituição *"
                  erro={errors.nomeInstituicao?.message}
                  {...register('nomeInstituicao')}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo
                    id="nuit"
                    label="NUIT da instituição *"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="9 dígitos"
                    erro={errors.nuit?.message}
                    {...register('nuit')}
                  />
                  <Campo
                    id="nrRegistoBm"
                    label="N.º de registo no Banco de Moçambique *"
                    erro={errors.nrRegistoBm?.message}
                    ajuda="Obrigatório para operadores de microcrédito."
                    {...register('nrRegistoBm')}
                  />
                </div>
              </div>

              <div className={cn('space-y-4', passo !== 1 && 'hidden')}>
                <Campo
                  id="contacto"
                  type="tel"
                  label="Telefone da instituição *"
                  placeholder="84 123 4567 ou 21 123 456"
                  erro={errors.contacto?.message}
                  {...register('contacto')}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <CampoSelect
                    id="provincia"
                    label="Província *"
                    opcoes={PROVINCIAS.map((p) => [p, p] as [string, string])}
                    vazio="Escolha…"
                    erro={errors.provincia?.message}
                    {...register('provincia')}
                  />
                  <Campo id="cidade" label="Distrito / cidade *" erro={errors.cidade?.message} {...register('cidade')} />
                </div>
                <Campo
                  id="endereco"
                  label="Endereço *"
                  placeholder="Av. 24 de Julho, n.º 123, 1.º andar"
                  erro={errors.endereco?.message}
                  {...register('endereco')}
                />
              </div>

              <div className={cn('space-y-4', passo !== 2 && 'hidden')}>
                <Campo
                  id="nomeAdmin"
                  label="O seu nome completo *"
                  autoComplete="name"
                  erro={errors.nomeAdmin?.message}
                  {...register('nomeAdmin')}
                />
                {passo === 2 && (
                  <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                    {(
                      [
                        ['Instituição', v.nomeInstituicao],
                        ['NUIT', v.nuit?.replace(/\s/g, '')],
                        ['Registo no BM', v.nrRegistoBm],
                        ['Telefone', normalizarContacto(v.contacto ?? '') ?? v.contacto],
                        ['Morada', moradaCompleta({ endereco: v.endereco ?? '', cidade: v.cidade ?? '', provincia: v.provincia ?? '' })],
                        ['Email da conta', sessao.user.email],
                      ] as [string, string | undefined][]
                    ).map(([k, val]) => (
                      <div key={k}>
                        <dt className="text-xs text-muted-foreground">{k}</dt>
                        <dd className="font-medium break-words">{val || '—'}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={declaro} onChange={(e) => setDeclaro(e.target.checked)} />
                  <span>
                    Declaro que os dados são verdadeiros e que a instituição está registada no Banco de Moçambique como
                    operador de microcrédito. {/* TODO(confirmar): texto da declaração com jurista */}
                  </span>
                </label>
              </div>

              {erro && <Alerta>{erro}</Alerta>}

              <div className="flex justify-between gap-2 pt-2">
                <Button type="button" variant="outline" disabled={passo === 0} onClick={() => setPasso((p) => p - 1)}>
                  Anterior
                </Button>
                {passo < PASSOS.length - 1 ? (
                  <Button type="button" onClick={() => void seguinte()}>
                    Seguinte
                  </Button>
                ) : (
                  <Button type="submit" disabled={isSubmitting || !declaro}>
                    {isSubmitting && <Loader2 size={16} className="mr-2 animate-spin" />}
                    Concluir e iniciar teste
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          A seguir vai registar este dispositivo (cada utilizador pode usar 1 PC, 2 telemóveis e 1 tablet).
        </p>
      </main>
    </div>
  )
}
