import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import LandingPage from '@/pages/landing/LandingPage'
import { AppShell } from '@/app/AppShell'
import DashboardPage from '@/modules/dashboard/DashboardPage'
import { AuthProvider } from '@/modules/auth/AuthProvider'
import { RotaProtegida } from '@/modules/auth/RotaProtegida'
import LoginPage from '@/modules/auth/LoginPage'
import RegistarPage from '@/modules/auth/RegistarPage'
import RecuperarPage from '@/modules/auth/RecuperarPage'
import NovaPalavraPassePage from '@/modules/auth/NovaPalavraPassePage'
import RegistarDispositivoPage from '@/modules/dispositivos/RegistarDispositivoPage'
import ContaPage from '@/modules/conta/ContaPage'
import ConfiguracoesPage from '@/modules/configuracoes/ConfiguracoesPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutos
      retry: 2,
    },
  },
})

// Página de placeholder para módulos ainda a desenvolver
function EmDesenvolvimento({ nome }: { nome: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 text-center">
      <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
        <span className="text-2xl">🚧</span>
      </div>
      <h2 className="text-xl font-semibold mb-2">{nome}</h2>
      <p className="text-muted-foreground text-sm">Este módulo será implementado nas fases seguintes.</p>
    </div>
  )
}

function AreaApp() {
  return (
    <RotaProtegida>
      <AppShell>
        <Outlet />
      </AppShell>
    </RotaProtegida>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {/* BASE_URL é '/' localmente e '/phakiti/' no GitHub Pages */}
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Routes>
            {/* Página pública */}
            <Route path="/" element={<LandingPage />} />

            {/* Autenticação (Fase 1) */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/registar" element={<RegistarPage />} />
            <Route path="/recuperar" element={<RecuperarPage />} />
            <Route path="/nova-palavra-passe" element={<NovaPalavraPassePage />} />
            <Route path="/dispositivo" element={<RegistarDispositivoPage />} />

            {/* Área da aplicação: sessão + instituição + dispositivo activo */}
            <Route path="/app" element={<AreaApp />}>
              <Route index element={<DashboardPage />} />
              <Route path="conta" element={<ContaPage />} />
              <Route path="clientes" element={<EmDesenvolvimento nome="Módulo de Clientes — Fase 2" />} />
              <Route path="emprestimos" element={<EmDesenvolvimento nome="Módulo de Empréstimos — Fase 3" />} />
              <Route path="pagamentos" element={<EmDesenvolvimento nome="Módulo de Pagamentos — Fase 4" />} />
              <Route path="cobranca" element={<EmDesenvolvimento nome="Módulo de Cobrança — Fase 5" />} />
              <Route path="reclamacoes" element={<EmDesenvolvimento nome="Módulo de Reclamações — Fase 6" />} />
              <Route path="relatorios" element={<EmDesenvolvimento nome="Módulo de Relatórios — Fase 6" />} />
              <Route
                path="configuracoes"
                element={
                  <RotaProtegida permissao="configuracoes.ler">
                    <ConfiguracoesPage />
                  </RotaProtegida>
                }
              />
            </Route>

            {/* Super Admin (Fase 8) */}
            <Route
              path="/superadmin/*"
              element={
                <RotaProtegida papeis={['super_admin']}>
                  <EmDesenvolvimento nome="Super Admin — Fase 8" />
                </RotaProtegida>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
