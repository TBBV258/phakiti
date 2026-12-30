import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from '@/app/AppShell'
import { AuthProvider } from '@/modules/auth/AuthProvider'
import { RotaProtegida } from '@/modules/auth/RotaProtegida'
import { GestorOffline } from '@/offline/GestorOffline'
import { EcraCarregamento } from '@/modules/auth/componentes'
import { EstatisticasPublicas } from '@/lib/estatisticas'
import { ErroGlobal } from '@/app/ErroGlobal'
import { TituloPagina } from '@/app/TituloPagina'

// Cada página é carregada só quando é aberta (o service worker guarda todas para uso offline)
const LandingPage = lazy(() => import('@/pages/landing/LandingPage'))
const DashboardPage = lazy(() => import('@/modules/dashboard/DashboardPage'))
const LoginPage = lazy(() => import('@/modules/auth/LoginPage'))
const RegistarPage = lazy(() => import('@/modules/auth/RegistarPage'))
const RecuperarPage = lazy(() => import('@/modules/auth/RecuperarPage'))
const NovaPalavraPassePage = lazy(() => import('@/modules/auth/NovaPalavraPassePage'))
const RegistarDispositivoPage = lazy(() => import('@/modules/dispositivos/RegistarDispositivoPage'))
const BoasVindasPage = lazy(() => import('@/modules/onboarding/BoasVindasPage'))
const TermosPage = lazy(() => import('@/pages/legal/TermosPage'))
const PrivacidadePage = lazy(() => import('@/pages/legal/PrivacidadePage'))
const ContaPage = lazy(() => import('@/modules/conta/ContaPage'))
const ConfiguracoesPage = lazy(() => import('@/modules/configuracoes/ConfiguracoesPage'))
const ClientesPage = lazy(() => import('@/modules/clientes/ClientesPage'))
const ClienteFormPage = lazy(() => import('@/modules/clientes/ClienteFormPage'))
const ClienteDetalhePage = lazy(() => import('@/modules/clientes/ClienteDetalhePage'))
const ImportarClientesPage = lazy(() => import('@/modules/clientes/ImportarClientesPage'))
const GruposPage = lazy(() => import('@/modules/grupos/GruposPage'))
const GrupoFormPage = lazy(() => import('@/modules/grupos/GrupoFormPage'))
const GrupoDetalhePage = lazy(() => import('@/modules/grupos/GrupoDetalhePage'))
const EmprestimosPage = lazy(() => import('@/modules/emprestimos/EmprestimosPage'))
const SimuladorPage = lazy(() => import('@/modules/emprestimos/SimuladorPage'))
const EmprestimoDetalhePage = lazy(() => import('@/modules/emprestimos/EmprestimoDetalhePage'))
const ProdutosPage = lazy(() => import('@/modules/emprestimos/ProdutosPage'))
const PagamentosPage = lazy(() => import('@/modules/pagamentos/PagamentosPage'))
const SuperAdminPage = lazy(() => import('@/modules/superadmin/SuperAdminPage'))
const CobrancaPage = lazy(() => import('@/modules/cobranca/CobrancaPage'))
const ReclamacoesPage = lazy(() => import('@/modules/reclamacoes/ReclamacoesPage'))
const RelatoriosPage = lazy(() => import('@/modules/relatorios/RelatoriosPage'))
const LicencaPage = lazy(() => import('@/modules/licenca/LicencaPage'))
const SuportePage = lazy(() => import('@/modules/suporte/SuportePage'))
const NaoEncontradaPage = lazy(() => import('@/pages/NaoEncontradaPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutos
      retry: 2,
    },
  },
})

function AreaApp() {
  return (
    <RotaProtegida>
      <AppShell>
        <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">A carregar…</p>}>
          <Outlet />
        </Suspense>
      </AppShell>
    </RotaProtegida>
  )
}

export default function App() {
  return (
    <ErroGlobal>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <GestorOffline />
        {/* BASE_URL é '/' localmente e '/phakiti/' no GitHub Pages */}
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <EstatisticasPublicas />
          <TituloPagina />
          <Suspense fallback={<EcraCarregamento />}>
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
              <Route path="reclamacoes" element={<RotaProtegida permissao="reclamacoes.ler"><ReclamacoesPage /></RotaProtegida>} />
              <Route path="relatorios" element={<RelatoriosPage />} />
              <Route path="licenca" element={<RotaProtegida permissao="utilizadores.editar"><LicencaPage /></RotaProtegida>} />
              <Route path="suporte" element={<SuportePage />} />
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
            <Route path="*" element={<NaoEncontradaPage />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
    </ErroGlobal>
  )
}
