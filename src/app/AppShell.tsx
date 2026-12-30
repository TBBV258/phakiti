import React from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Banknote,
  PhoneCall,
  MessageSquareWarning,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  Bell,
  UsersRound,
  ArrowLeft,
  KeyRound,
  LifeBuoy,
} from 'lucide-react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { SimboloPhakiti } from '@/components/marca'
import { AlternarTema } from '@/components/tema'
import { situacaoLicenca } from '@/lib/licenca'
import { NOMES_PAPEL } from '@/lib/tipos'
import { useAuth } from '@/modules/auth/contexto'
import { TrialBanner } from '@/modules/licenca/TrialBanner'
import { IndicadorLigacao } from '@/offline/IndicadorLigacao'
import { dbOffline } from '@/offline/db'

interface NavItem {
  label: string
  /** Nome curto para a barra inferior do telemóvel */
  curto?: string
  href: string
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
  /** Qualquer uma destas permissões mostra o item */
  permissoes?: string[]
  /** Aparece na barra inferior do telemóvel */
  barraInferior?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Início', href: '/app', icon: LayoutDashboard, barraInferior: true },
  { label: 'Clientes', href: '/app/clientes', icon: Users, permissoes: ['clientes.ler'], barraInferior: true },
  { label: 'Grupos', href: '/app/grupos', icon: UsersRound, permissoes: ['clientes.ler'] },
  { label: 'Empréstimos', curto: 'Crédito', href: '/app/emprestimos', icon: CreditCard, permissoes: ['emprestimos.ler'], barraInferior: true },
  { label: 'Pagamentos', curto: 'Pagam.', href: '/app/pagamentos', icon: Banknote, permissoes: ['pagamentos.ler'], barraInferior: true },
  { label: 'Cobrança', href: '/app/cobranca', icon: PhoneCall, permissoes: ['cobrancas.ler'] },
  { label: 'Reclamações', href: '/app/reclamacoes', icon: MessageSquareWarning, permissoes: ['reclamacoes.ler'] },
  { label: 'Relatórios', href: '/app/relatorios', icon: BarChart3, permissoes: ['relatorios.ler', 'relatorios.reclamacoes'] },
  { label: 'Configurações', href: '/app/configuracoes', icon: Settings, permissoes: ['configuracoes.ler'] },
  { label: 'Licença', href: '/app/licenca', icon: KeyRound, permissoes: ['utilizadores.editar'] },
  { label: 'Suporte', href: '/app/suporte', icon: LifeBuoy },
]

function iniciais(nome: string | undefined) {
  if (!nome) return '?'
  const partes = nome.trim().split(/\s+/)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
}

function estaActivo(href: string, caminho: string) {
  return href === '/app' ? caminho === '/app' : caminho === href || caminho.startsWith(href + '/')
}

function useItensVisiveis() {
  const { tem } = useAuth()
  return NAV_ITEMS.filter((i) => !i.permissoes || i.permissoes.some((p) => tem(p)))
}

function NavLink({ item, aoNavegar }: { item: NavItem; aoNavegar?: () => void }) {
  const { pathname } = useLocation()
  const activo = estaActivo(item.href, pathname)
  return (
    <Link
      to={item.href}
      onClick={aoNavegar}
      aria-current={activo ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold transition-colors duration-150',
        activo
          ? 'bg-primary-soft text-primary-soft-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <item.icon size={19} strokeWidth={activo ? 2.4 : 2} />
      {item.label}
    </Link>
  )
}

function SidebarContent({ aoNavegar }: { aoNavegar?: () => void }) {
  const { perfil, instituicao, sair } = useAuth()
  // As operações feitas sem ligação ficam no dispositivo e só seguem quando esta conta voltar a entrar
  async function sairComAviso() {
    const pendentes = perfil ? await dbOffline.outbox.where('utilizador').equals(perfil.user_id).count().catch(() => 0) : 0
    if (
      pendentes > 0 &&
      !window.confirm(
        `Tem ${pendentes} operação(ões) feitas sem ligação ainda por enviar. Ficam guardadas neste dispositivo e só são enviadas quando voltar a entrar com esta conta.\n\nSair mesmo assim?`,
      )
    )
      return
    await sair()
  }
  const itens = useItensVisiveis()

  return (
    <div className="flex h-full flex-col bg-card">
      {/* Marca */}
      <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-5">
        <SimboloPhakiti fundo className="h-9 w-9 shrink-0" />
        <div className="leading-tight">
          <p className="font-display text-base font-bold tracking-wide text-marca">PHAKITI</p>
          <p className="text-xs text-muted-foreground">Portal da Instituição</p>
        </div>
      </div>

      {/* Instituição activa e licença */}
      <div className="space-y-2 border-b border-border p-4">
        <div className="rounded-md bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">Instituição activa</p>
          <p className="truncate font-semibold">{instituicao?.nome ?? '—'}</p>
          {instituicao?.nuit && <p className="font-mono text-xs text-primary">NUIT {instituicao.nuit}</p>}
        </div>
        <TrialBanner compacto />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Menu da instituição">
        {itens.map((item) => (
          <NavLink key={item.href} item={item} aoNavegar={aoNavegar} />
        ))}
      </nav>

      {/* Utilizador */}
      <div className="flex items-center justify-between gap-2 border-t border-border p-4">
        <Link to="/app/conta" onClick={aoNavegar} className="flex min-w-0 items-center gap-2.5 rounded-md hover:opacity-80">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marca text-sm font-semibold text-marca-foreground">
            {iniciais(perfil?.nome)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{perfil?.nome}</span>
            <span className="block truncate text-xs text-muted-foreground">{perfil && NOMES_PAPEL[perfil.papel]}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => void sairComAviso()}
          aria-label="Sair"
          title="Sair"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9 md:w-9"
        >
          <LogOut size={18} />
        </button>
      </div>
    </div>
  )
}

/** Barra de navegação inferior (telemóvel) */
function BarraInferior() {
  const { pathname } = useLocation()
  const itens = useItensVisiveis().filter((i) => i.barraInferior)
  if (itens.length < 2) return null
  return (
    <nav
      aria-label="Navegação inferior"
      className="fixed inset-x-0 bottom-0 z-30 grid h-16 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}
    >
      {itens.map((item) => {
        const activo = estaActivo(item.href, pathname)
        return (
          <Link
            key={item.href}
            to={item.href}
            aria-current={activo ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 text-xs font-medium',
              activo ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            <item.icon size={20} strokeWidth={activo ? 2.4 : 2} />
            {item.curto ?? item.label}
          </Link>
        )
      })}
    </nav>
  )
}

function useTituloSeccao() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/app/conta')) return 'A minha conta'
  return NAV_ITEMS.find((i) => estaActivo(i.href, pathname))?.label ?? 'Início'
}

/** Botão "Voltar": regressa à janela anterior; sem histórico na app, sobe um nível no caminho. */
function BotaoVoltar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  if (pathname === '/app' || pathname === '/app/') return null
  function voltar() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(pathname.replace(/\/[^/]+\/?$/, '') || '/app')
  }
  return (
    <button
      type="button"
      onClick={voltar}
      aria-label="Voltar à janela anterior"
      title="Voltar à janela anterior"
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border px-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft size={17} />
      <span className="hidden sm:inline">Voltar</span>
    </button>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarAberta, setSidebarAberta] = React.useState(false)
  const { perfil, instituicao, licenca } = useAuth()
  const titulo = useTituloSeccao()
  const s = situacaoLicenca(licenca)
  const temAviso = (s.tipo === 'trial' && s.urgencia !== 'normal') || s.tipo === 'expirada' || s.tipo === 'suspensa'

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a href="#conteudo" className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Saltar para o conteúdo
      </a>
      <aside className="hidden w-64 shrink-0 border-r border-border lg:flex lg:flex-col">
        <SidebarContent />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={sidebarAberta} onOpenChange={setSidebarAberta}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border lg:hidden md:h-9 md:w-9"
                  aria-label="Abrir menu"
                >
                  <Menu size={20} />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <SidebarContent aoNavegar={() => setSidebarAberta(false)} />
              </SheetContent>
            </Sheet>
            <BotaoVoltar />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold leading-tight">{titulo}</p>
              <p className="truncate text-xs text-muted-foreground lg:hidden">{instituicao?.nome}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <IndicadorLigacao />
            <AlternarTema />
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to="/app/conta"
                    aria-label="Notificações"
                    className="relative inline-flex h-11 w-11 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground md:h-9 md:w-9"
                  >
                    <Bell size={17} />
                    {temAviso && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive" />}
                  </Link>
                </TooltipTrigger>
                <TooltipContent>{temAviso ? 'Aviso de licença' : 'Sem notificações'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Link
              to="/app/conta"
              aria-label="A minha conta"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-marca text-xs font-semibold text-marca-foreground lg:hidden"
            >
              {iniciais(perfil?.nome)}
            </Link>
          </div>
        </header>

        <TrialBanner apenasUrgente />

        <main id="conteudo" tabIndex={-1} className="flex-1 overflow-auto p-4 pb-24 outline-none md:p-6 md:pb-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>

      <BarraInferior />
    </div>
  )
}
