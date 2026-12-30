import React from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { SimboloPhakiti } from '@/components/marca'
import { AlternarTema } from '@/components/tema'

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('flex items-center gap-2', className)}>
      <SimboloPhakiti fundo className="h-9 w-9" />
      <span className="font-display text-xl font-bold tracking-wide text-marca">PHAKITI</span>
    </Link>
  )
}

/** Página de autenticação: barra mínima, cartão centrado com o símbolo e rodapé */
export function AuthLayout({
  titulo,
  descricao,
  children,
  largura = 'max-w-md',
  etiqueta,
  rodape,
}: {
  titulo: string
  descricao?: React.ReactNode
  children: React.ReactNode
  largura?: string
  /** Pequeno destaque acima do título (ex.: "Teste gratuito de 45 dias") */
  etiqueta?: string
  /** Conteúdo por baixo do formulário, separado por uma linha */
  rodape?: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft size={17} />
          <span className="hidden sm:inline">Voltar à página inicial</span>
          <span className="sm:hidden">Início</span>
        </Link>
        <AlternarTema />
      </header>

      <main id="conteudo" className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
        <section className={cn('flex w-full flex-col gap-6 rounded-xl border border-border bg-card p-6 sm:p-8', largura)}>
          <header className="flex flex-col items-center gap-2 text-center">
            <Link to="/" aria-label="Phakiti — página inicial">
              <SimboloPhakiti fundo className="h-14 w-14 rounded-lg" />
            </Link>
            {etiqueta && (
              <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-foreground">{etiqueta}</span>
            )}
            <h1 className="font-display text-2xl font-semibold">{titulo}</h1>
            {descricao && <div className="text-sm text-muted-foreground text-balance">{descricao}</div>}
          </header>
          {children}
          {rodape && <div className="border-t border-border pt-4 text-center text-sm text-muted-foreground">{rodape}</div>}
        </section>
      </main>

      <footer className="px-4 py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Phakiti Moçambique · Plataforma SaaS de Microcrédito
      </footer>
    </div>
  )
}

/** Selo de segurança mostrado nas páginas de entrada */
export function SeloSeguranca({ texto = 'Ligação encriptada (HTTPS)' }: { texto?: string }) {
  return (
    <span className="mt-2 inline-flex items-center gap-1.5 text-xs">
      <ShieldCheck size={15} className="text-primary" />
      {texto}
    </span>
  )
}

export function Campo({
  id,
  label,
  erro,
  ajuda,
  className,
  icone: Icone,
  acaoLabel,
  type,
  ...props
}: React.ComponentProps<typeof Input> & {
  id: string
  label: string
  erro?: string
  ajuda?: string
  /** Ícone à esquerda do campo */
  icone?: React.ComponentType<{ size?: number; className?: string }>
  /** Elemento ao lado do rótulo (ex.: "Esqueceu?") */
  acaoLabel?: React.ReactNode
}) {
  const [visivel, setVisivel] = React.useState(false)
  const palavraPasse = type === 'password'
  // O leitor de ecrã lê o erro (ou a ajuda) quando o campo recebe o foco
  const idNota = erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {acaoLabel}
      </div>
      <div className="relative flex items-center">
        {Icone && <Icone size={17} className="pointer-events-none absolute left-3 text-muted-foreground" />}
        <Input
          id={id}
          type={palavraPasse && visivel ? 'text' : type}
          aria-invalid={!!erro}
          aria-describedby={idNota}
          className={cn(Icone && 'pl-10', palavraPasse && 'pr-11', erro && 'border-destructive')}
          {...props}
        />
        {palavraPasse && (
          <button
            type="button"
            onClick={() => setVisivel((v) => !v)}
            aria-label={visivel ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
            aria-pressed={visivel}
            className="absolute right-0.5 inline-flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visivel ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {erro ? (
        <p id={`${id}-erro`} className="text-xs text-destructive">{erro}</p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">{ajuda}</p>
      ) : null}
    </div>
  )
}
export function Alerta({ tipo = 'erro', children }: { tipo?: 'erro' | 'sucesso' | 'info'; children: React.ReactNode }) {
  const Icone = tipo === 'sucesso' ? CheckCircle2 : AlertCircle
  return (
    <div
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={cn(
        'flex gap-2 rounded-md border p-3 text-sm',
        tipo === 'erro' && 'border-destructive/30 bg-destructive/10 text-destructive',
        tipo === 'sucesso' && 'border-success/30 bg-success/10 text-success-foreground',
        tipo === 'info' && 'border-info/30 bg-info/10 text-info-foreground',
      )}
    >
      <Icone size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export function EcraCarregamento({ texto = 'A carregar…' }: { texto?: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center gap-2 text-muted-foreground text-sm">
      <Loader2 size={18} className="animate-spin" />
      {texto}
    </div>
  )
}
