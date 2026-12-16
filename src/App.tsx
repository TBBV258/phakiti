import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Hammer } from 'lucide-react'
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
import BoasVindasPage from '@/modules/onboarding/BoasVindasPage'
import TermosPage from '@/pages/legal/TermosPage'
import PrivacidadePage from '@/pages/legal/PrivacidadePage'
import ContaPage from '@/modules/conta/ContaPage'
import ConfiguracoesPage from '@/modules/configuracoes/ConfiguracoesPage'
import ClientesPage from '@/modules/clientes/ClientesPage'
import ClienteFormPage from '@/modules/clientes/ClienteFormPage'
import ClienteDetalhePage from '@/modules/clientes/ClienteDetalhePage'
import ImportarClientesPage from '@/modules/clientes/ImportarClientesPage'
import GruposPage from '@/modules/grupos/GruposPage'
import GrupoFormPage from '@/modules/grupos/GrupoFormPage'
import GrupoDetalhePage from '@/modules/grupos/GrupoDetalhePage'
import EmprestimosPage from '@/modules/emprestimos/EmprestimosPage'
import SimuladorPage from '@/modules/emprestimos/SimuladorPage'
import EmprestimoDetalhePage from '@/modules/emprestimos/EmprestimoDetalhePage'
import ProdutosPage from '@/modules/emprestimos/ProdutosPage'
import PagamentosPage from '@/modules/pagamentos/PagamentosPage'
import SuperAdminPage from '@/modules/superadmin/SuperAdminPage'
import CobrancaPage from '@/modules/cobranca/CobrancaPage'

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
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
        <Hammer size={22} />
      </span>
      <h2 className="text-xl font-semibold">{nome}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Este módulo está em desenvolvimento e fica disponível nas próximas actualizações.
      </p>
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
            {/* Primeiro acesso: dados obrigatórios da instituição */}
            <Route path="/boas-vindas" element={<BoasVindasPage />} />
            {/* Documentos legais (públicos) */}
            <Route path="/termos" element={<TermosPage />} />
            <Route path="/privacidade" element={<PrivacidadePage />} />
            <Route path="/recuperar" element={<RecuperarPage />} />
            <Route path="/nova-palavra-passe" element={<NovaPalavraPassePage />} />
            <Route path="/dispositivo" element={<RegistarDispositivoPage />} />

            {/* Área da aplicação: sessão + instituição + dispositivo activo */}
            <Route path="/app" element={<AreaApp />}>
              <Route index element={<DashboardPage />} />
              <Route path="conta" element={<ContaPage />} />
              {/* Clientes e grupos (Fase 2) */}
              <Route path="clientes" element={<RotaProtegida permissao="clientes.ler"><ClientesPage /></RotaProtegida>} />
              <Route path="clientes/novo" element={<RotaProtegida permissao="clientes.criar"><ClienteFormPage /></RotaProtegida>} />
              <Route path="clientes/importar" element={<RotaProtegida permissao="clientes.criar"><ImportarClientesPage /></RotaProtegida>} />
              <Route path="clientes/:id" element={<RotaProtegida permissao="clientes.ler"><ClienteDetalhePage /></RotaProtegida>} />
              <Route path="clientes/:id/editar" element={<RotaProtegida permissao="clientes.editar"><ClienteFormPage /></RotaProtegida>} />
              <Route path="grupos" element={<RotaProtegida permissao="clientes.ler"><GruposPage /></RotaProtegida>} />
              <Route path="grupos/novo" element={<RotaProtegida permissao="clientes.criar"><GrupoFormPage /></RotaProtegida>} />
              <Route path="grupos/:id" element={<RotaProtegida permissao="clientes.ler"><GrupoDetalhePage /></RotaProtegida>} />
              <Route path="grupos/:id/editar" element={<RotaProtegida permissao="clientes.editar"><GrupoFormPage /></RotaProtegida>} />
              {/* Crédito (Fase 3) */}
              <Route path="emprestimos" element={<RotaProtegida permissao="emprestimos.ler"><EmprestimosPage /></RotaProtegida>} />
              <Route path="emprestimos/simulador" element={<RotaProtegida permissao="emprestimos.criar"><SimuladorPage /></RotaProtegida>} />
              <Route path="emprestimos/produtos" element={<RotaProtegida permissao="emprestimos.editar"><ProdutosPage /></RotaProtegida>} />
              <Route path="emprestimos/:id" element={<RotaProtegida permissao="emprestimos.ler"><EmprestimoDetalhePage /></RotaProtegida>} />
              <Route path="pagamentos" element={<RotaProtegida permissao="pagamentos.ler"><PagamentosPage /></RotaProtegida>} />
              <Route path="cobranca" element={<RotaProtegida permissao="cobrancas.ler"><CobrancaPage /></RotaProtegida>} />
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
                  <SuperAdminPage />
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
