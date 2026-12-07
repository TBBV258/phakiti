import React from 'react'
import { Link, useLocation } from 'react-router-dom'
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
  UserCircle,
  UsersRound,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { situacaoLicenca } from '@/lib/licenca'
import { NOMES_PAPEL } from '@/lib/tipos'
import { useAuth } from '@/modules/auth/contexto'
import { TrialBanner } from '@/modules/licenca/TrialBanner'

interface NavItem {
  label: string
  href: string
  icon: React.ComponentType<{ size?: number; className?: string }>
  /** Qualquer uma destas permissões mostra o item */
  permissoes?: string[]
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Início', href: '/app', icon: LayoutDashboard },
  { label: 'Clientes', href: '/app/clientes', icon: Users, permissoes: ['clientes.ler'] },
  { label: 'Grupos', href: '/app/grupos', icon: UsersRound, permissoes: ['clientes.ler'] },
  { label: 'Empréstimos', href: '/app/emprestimos', icon: CreditCard, permissoes: ['emprestimos.ler'] },
  { label: 'Pagamentos', href: '/app/pagamentos', icon: Banknote, permissoes: ['pagamentos.ler'] },
  { label: 'Cobrança', href: '/app/cobranca', icon: PhoneCall, permissoes: ['cobrancas.ler'] },
  { label: 'Reclamações', href: '/app/reclamacoes', icon: MessageSquareWarning, permissoes: ['reclamacoes.ler'] },
  { label: 'Relatórios', href: '/app/relatorios', icon: BarChart3, permissoes: ['relatorios.ler', 'relatorios.reclamacoes'] },
  { label: 'Configurações', href: '/app/configuracoes', icon: Settings, permissoes: ['configuracoes.ler'] },
]

function iniciais(nome: string | undefined) {
  if (!nome) return '?'
  const partes = nome.trim().split(/\s+/)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
}

function NavLink({ item, aoNavegar }: { item: NavItem; aoNavegar?: () => void }) {
  const location = useLocation()
  const active =
    item.href === '/app'
      ? location.pathname === '/app'
      : location.pathname === item.href || location.pathname.startsWith(item.href + '/')

  return (
    <Link
      to={item.href}
      onClick={aoNavegar}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
        active ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <item.icon size={16} />
      {item.label}
    </Link>
  )
}

function SidebarContent({ aoNavegar }: { aoNavegar?: () => void }) {
  const { perfil, instituicao, sessao, tem, sair } = useAuth()
  const itens = NAV_ITEMS.filter((i) => !i.permissoes || i.permissoes.some((p) => tem(p)))

  return (
    <div className="flex flex-col h-full px-3">
      <div className="flex items-center gap-2 py-4 px-1">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center flex-shrink-0">
          <span className="text-white font-bold text-xs">P</span>
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-foreground leading-tight">Phakiti</p>
          <p className="text-xs text-muted-foreground truncate">{instituicao?.nome}</p>
        </div>
      </div>

      <Separator className="mb-4" />

      <div className="mb-4 px-1">
        <TrialBanner compacto />
      </div>

      <nav className="flex-1 space-y-1">
        {itens.map((item) => (
          <NavLink key={item.href} item={item} aoNavegar={aoNavegar} />
        ))}
      </nav>

      <Separator className="my-3" />

      <div className="pb-4 space-y-1">
        <Link
          to="/app/conta"
          onClick={aoNavegar}
          className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted transition-colors"
        >
          <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
            <span className="text-xs text-primary font-semibold">{iniciais(perfil?.nome)}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">{perfil?.nome}</p>
            <p className="text-xs text-muted-foreground truncate">
              {perfil && NOMES_PAPEL[perfil.papel]} · {sessao?.user.email}
            </p>
          </div>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2 text-muted-foreground hover:text-destructive"
          onClick={() => void sair()}
        >
          <LogOut size={14} />
          Sair
        </Button>
      </div>
    </div>
  )
}

interface AppShellProps {
  children: React.ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const [sidebarAberta, setSidebarAberta] = React.useState(false)
  const { perfil, licenca } = useAuth()
  const s = situacaoLicenca(licenca)
  const temAviso = (s.tipo === 'trial' && s.urgencia !== 'normal') || s.tipo === 'expirada' || s.tipo === 'suspensa'

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <aside className="hidden md:flex flex-col w-60 border-r border-border flex-shrink-0">
        <SidebarContent />
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-14 flex items-center justify-between px-4 md:px-6 border-b border-border flex-shrink-0">
          <Sheet open={sidebarAberta} onOpenChange={setSidebarAberta}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu size={20} />
                <span className="sr-only">Abrir menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-60 p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SidebarContent aoNavegar={() => setSidebarAberta(false)} />
            </SheetContent>
          </Sheet>

          <div className="flex-1" />

          <div className="flex items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative" asChild>
                    <Link to="/app/conta" aria-label="Notificações">
                      <Bell size={18} />
                      {temAviso && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-destructive rounded-full" />}
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{temAviso ? 'Aviso de licença' : 'Sem notificações'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <Link to="/app/conta" className="flex items-center gap-2 pl-2 border-l border-border" aria-label="A minha conta">
              <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center">
                {perfil ? (
                  <span className="text-xs text-primary font-semibold">{iniciais(perfil.nome)}</span>
                ) : (
                  <UserCircle size={16} />
                )}
              </div>
            </Link>
          </div>
        </header>

        <TrialBanner apenasUrgente />

        <main className="flex-1 overflow-auto p-4 md:p-6">{children}</main>
      </div>
    </div>
  )
}
