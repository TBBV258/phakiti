// Estrutura comum das páginas legais (Termos e Privacidade)
import React from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import { Logo } from '@/modules/auth/componentes'
import { AlternarTema } from '@/components/tema'
import { DATA_LEGAL } from './constantes'

export function Seccao({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
    </section>
  )
}

export function LayoutLegal({
  titulo,
  indice,
  children,
}: {
  titulo: string
  indice: [string, string][]
  children: React.ReactNode
}) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <Logo />
          <nav className="flex items-center gap-1 text-sm sm:gap-4">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? window.history.back() : window.location.assign(import.meta.env.BASE_URL))}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft size={16} /> Voltar
            </button>
            <Link to="/termos" className="hidden text-muted-foreground hover:text-foreground sm:inline">
              Termos
            </Link>
            <Link to="/privacidade" className="hidden text-muted-foreground hover:text-foreground sm:inline">
              Privacidade
            </Link>
          <AlternarTema />
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">{titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Versão de {DATA_LEGAL} · Aplica-se à plataforma Phakiti (web, PC, tablet e telemóvel).
        </p>

        {/* TODO(confirmar): texto completo a validar por jurista antes da produção */}
        <div className="mt-6 flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p>
            Versão provisória, em revisão jurídica. A entidade que explora o Phakiti está em constituição: a denominação,
            o NUIT e a sede serão publicados aqui antes do início da actividade comercial.
          </p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[14rem_1fr]">
          <nav aria-label="Índice" className="hidden lg:block">
            <ol className="sticky top-20 space-y-1.5 text-sm">
              {indice.map(([id, t], i) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-muted-foreground hover:text-foreground">
                    {i + 1}. {t}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="space-y-8 rounded-xl border bg-background p-6 sm:p-8">{children}</article>
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Phakiti · <Link to="/" className="hover:underline">Página inicial</Link> ·{' '}
          <Link to="/registar" className="hover:underline">Criar conta</Link>
        </p>
      </main>
    </div>
  )
}
