import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Menu,
  X,
  ShieldCheck,
  TrendingUp,
  Users,
  FileText,
  Smartphone,
  BarChart3,
} from 'lucide-react'
import { Button } from '@/components/ui/button'

// Componente de Navegação
const Navegacao = React.memo(() => {
  const [menuAberto, setMenuAberto] = React.useState(false)

  return (
    <header className="fixed top-0 w-full z-50 border-b border-gray-800/50 bg-black/80 backdrop-blur-md">
      <nav className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center">
              <span className="text-white font-bold text-sm">P</span>
            </div>
            <span className="text-xl font-semibold text-white">Phakiti</span>
          </div>

          {/* Links centrais (desktop) */}
          <div className="hidden md:flex items-center justify-center gap-8 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <a href="#funcionalidades" className="text-sm text-white/60 hover:text-white transition-colors">
              Funcionalidades
            </a>
            <a href="#como-funciona" className="text-sm text-white/60 hover:text-white transition-colors">
              Como funciona
            </a>
            <a href="#conformidade" className="text-sm text-white/60 hover:text-white transition-colors">
              Conformidade BM
            </a>
          </div>

          {/* Botões (desktop) */}
          <div className="hidden md:flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm" className="text-white/80 hover:text-white">
                Entrar
              </Button>
            </Link>
            <Link to="/registar">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-500 text-white border-0"
              >
                Iniciar teste de 45 dias
              </Button>
            </Link>
          </div>

          {/* Botão menu mobile */}
          <button
            type="button"
            id="btn-menu-mobile"
            className="md:hidden text-white"
            onClick={() => setMenuAberto(!menuAberto)}
            aria-label="Abrir menu"
          >
            {menuAberto ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>

      {/* Menu mobile */}
      {menuAberto && (
        <div
          id="menu-mobile"
          className="md:hidden bg-black/95 backdrop-blur-md border-t border-gray-800/50"
          style={{ animation: 'slideDown 0.3s ease-out' }}
        >
          <div className="px-6 py-4 flex flex-col gap-4">
            <a href="#funcionalidades" className="text-sm text-white/60 hover:text-white transition-colors py-2" onClick={() => setMenuAberto(false)}>Funcionalidades</a>
            <a href="#como-funciona" className="text-sm text-white/60 hover:text-white transition-colors py-2" onClick={() => setMenuAberto(false)}>Como funciona</a>
            <a href="#conformidade" className="text-sm text-white/60 hover:text-white transition-colors py-2" onClick={() => setMenuAberto(false)}>Conformidade BM</a>
            <div className="flex flex-col gap-2 pt-4 border-t border-gray-800/50">
              <Link to="/login" onClick={() => setMenuAberto(false)}>
                <Button variant="ghost" size="sm" className="w-full text-white/80">Entrar</Button>
              </Link>
              <Link to="/registar" onClick={() => setMenuAberto(false)}>
                <Button size="sm" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white border-0">
                  Iniciar teste de 45 dias
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  )
})
Navegacao.displayName = 'Navegacao'

// Hero
const Hero = React.memo(() => (
  <section
    className="relative min-h-screen flex flex-col items-center justify-start px-6 pt-28 pb-20"
    style={{ animation: 'fadeIn 0.6s ease-out' }}
  >
    {/* Badge de novidade */}
    <aside className="mb-8 inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-full border border-emerald-700/50 bg-emerald-900/20 backdrop-blur-sm max-w-full">
      <span className="text-xs text-emerald-400 text-center whitespace-nowrap">
        Plataforma certificada para operadores de microcrédito em Moçambique
      </span>
      <a
        href="#conformidade"
        className="flex items-center gap-1 text-xs text-emerald-300 hover:text-white transition-all active:scale-95 whitespace-nowrap"
        aria-label="Saber mais sobre conformidade legal"
      >
        Saber mais
        <ArrowRight size={12} />
      </a>
    </aside>

    {/* Título principal */}
    <h1
      className="text-4xl md:text-5xl lg:text-6xl font-semibold text-center max-w-4xl leading-tight mb-6"
      style={{
        background: 'linear-gradient(to bottom, #ffffff, #ffffff, rgba(255,255,255,0.55))',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
        letterSpacing: '-0.03em',
      }}
    >
      Gestão de microcrédito<br />feita para Moçambique
    </h1>

    {/* Subtítulo */}
    <p className="text-sm md:text-base text-center max-w-2xl mb-10 text-white/60">
      Plataforma SaaS completa para operadores de microcrédito registados no Banco de Moçambique.
      <br />
      Conforme com o Aviso 8 e 9/GBM/2020. Funciona online e offline.
    </p>

    {/* CTAs */}
    <div className="flex flex-col sm:flex-row items-center gap-4 relative z-10 mb-16">
      <Link to="/registar" id="cta-trial">
        <Button
          size="lg"
          className="rounded-lg bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-600/70 text-white border-0 hover:scale-105 active:scale-95 transition-transform shadow-lg shadow-emerald-900/40"
        >
          Iniciar teste de 45 dias
          <ArrowRight size={16} />
        </Button>
      </Link>
      <a href="#demo" id="cta-demo">
        <Button
          variant="outline"
          size="lg"
          className="rounded-lg border-gray-700 text-white/80 hover:text-white hover:border-gray-500 bg-transparent"
        >
          Pedir demonstração
        </Button>
      </a>
    </div>

    {/* Preview do dashboard */}
    <div className="w-full max-w-5xl relative pb-20">
      {/* Glow de fundo */}
      <div
        className="absolute inset-0 pointer-events-none z-0"
        aria-hidden="true"
        style={{
          background: 'radial-gradient(ellipse at 50% 0%, rgba(16,185,129,0.15) 0%, transparent 70%)',
        }}
      />
      <div className="relative z-10 rounded-xl overflow-hidden border border-gray-800/60 shadow-2xl shadow-black/50">
        <img
          src={`${import.meta.env.BASE_URL}dashboard-preview.jpg`}
          alt="Phakiti — dashboard com carteira de crédito, desembolsos e mapa de atrasos"
          className="w-full h-auto"
          loading="eager"
        />
      </div>
    </div>
  </section>
))
Hero.displayName = 'Hero'

// Funcionalidades
const FUNCIONALIDADES = [
  {
    icon: Users,
    titulo: 'Gestão de Clientes e Grupos',
    descricao: 'Cadastro com BI, NUIT, documentos obrigatórios. Grupos solidários com actas e termos de responsabilidade.',
  },
  {
    icon: TrendingUp,
    titulo: 'Simulador e Planos de Crédito',
    descricao: 'Métodos flat, saldo devedor e Price. TAN, TAEG e FINC em PDF. Renegociações com histórico completo.',
  },
  {
    icon: FileText,
    titulo: 'Pagamentos e Comprovativos',
    descricao: 'Comprovativo obrigatório. Confirmação pelo caixa. Alocação automática mora → juros → capital. Recibos numerados.',
  },
  {
    icon: ShieldCheck,
    titulo: 'Garantias e Registo Notarial',
    descricao: 'Hipoteca, penhor, veículo, fiança. Upload da certidão notarial. Alerta antes do desembolso sem garantia.',
  },
  {
    icon: BarChart3,
    titulo: 'Relatórios e Dashboard KPI',
    descricao: 'PAR 30/60/90, carteira por classe, mapa de atrasos, extracto do cliente. Exportação PDF e Excel.',
  },
  {
    icon: Smartphone,
    titulo: 'Offline e Multi-dispositivo',
    descricao: 'PWA instalável. Funciona sem internet. Sincronização automática. 1 PC, 2 telemóveis e 1 tablet por utilizador.',
  },
]

const Funcionalidades = React.memo(() => (
  <section id="funcionalidades" className="py-20 px-6">
    <div className="max-w-7xl mx-auto">
      <div className="text-center mb-16">
        <h2 className="text-3xl md:text-4xl font-semibold text-white mb-4">
          Tudo o que precisa para gerir microcrédito
        </h2>
        <p className="text-white/60 max-w-2xl mx-auto">
          Desde o pedido até à liquidação, passando pelo livro de reclamações e os relatórios para o Banco de Moçambique.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {FUNCIONALIDADES.map((f, i) => (
          <div
            key={i}
            className="group p-6 rounded-xl border border-gray-800/60 bg-gray-900/40 hover:border-emerald-700/50 hover:bg-gray-900/60 transition-all duration-300"
          >
            <div className="w-10 h-10 rounded-lg bg-emerald-900/50 flex items-center justify-center mb-4 group-hover:bg-emerald-800/60 transition-colors">
              <f.icon size={20} className="text-emerald-400" />
            </div>
            <h3 className="text-white font-semibold mb-2">{f.titulo}</h3>
            <p className="text-sm text-white/55 leading-relaxed">{f.descricao}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
))
Funcionalidades.displayName = 'Funcionalidades'

// Conformidade legal
const Conformidade = React.memo(() => (
  <section id="conformidade" className="py-20 px-6 bg-emerald-950/20">
    <div className="max-w-4xl mx-auto text-center">
      <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-900/30 border border-emerald-700/40 mb-6">
        <ShieldCheck size={14} className="text-emerald-400" />
        <span className="text-xs text-emerald-400">Conformidade Legal</span>
      </div>
      <h2 className="text-3xl md:text-4xl font-semibold text-white mb-6">
        Construído sobre a lei moçambicana
      </h2>
      <p className="text-white/60 mb-12 leading-relaxed">
        O Phakiti foi desenhado com base nos Avisos 8, 9 e 10/GBM/2020 do Banco de Moçambique,
        no Decreto n.º 57/2004 (Regulamento das Microfinanças) e na Lei n.º 20/2020.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
        {[
          {
            titulo: 'Livro de Reclamações',
            desc: 'Electrónico com prazos de 30+10 dias, alertas automáticos e relatório mensal para o BM até ao dia 15.',
          },
          {
            titulo: 'Classificação de Risco',
            desc: 'Classes 1 a 5 com limiares configuráveis por cada instituição, alinhados com o Aviso 10/GBM/2020.',
          },
          {
            titulo: 'Registo no BM',
            desc: 'O onboarding exige o número/certificado de registo no Banco de Moçambique para activar a conta.',
          },
        ].map((item, i) => (
          <div key={i} className="p-5 rounded-xl border border-gray-800/60 bg-gray-900/40">
            <h3 className="text-white font-semibold mb-2">{item.titulo}</h3>
            <p className="text-sm text-white/55 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
))
Conformidade.displayName = 'Conformidade'

// Planos/Preços simples
const Planos = React.memo(() => (
  <section id="demo" className="py-20 px-6">
    <div className="max-w-xl mx-auto text-center">
      <h2 className="text-3xl font-semibold text-white mb-4">
        Comece já o seu teste gratuito
      </h2>
      <p className="text-white/60 mb-8">
        45 dias grátis, sem cartão de crédito. Avisos com 30, 15, 5, 3 e 1 dia de antecedência.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Link to="/registar" id="cta-trial-final">
          <Button
            size="lg"
            className="w-full sm:w-auto bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-600/70 text-white border-0 hover:scale-105 transition-transform"
          >
            Criar conta gratuita
            <ArrowRight size={16} />
          </Button>
        </Link>
        <a href="mailto:demo@phakiti.mz" id="cta-email-demo">
          <Button
            variant="outline"
            size="lg"
            className="w-full sm:w-auto border-gray-700 text-white/80 hover:text-white bg-transparent"
          >
            Pedir demonstração
          </Button>
        </a>
      </div>
    </div>
  </section>
))
Planos.displayName = 'Planos'

// Rodapé
const Rodape = () => (
  <footer className="border-t border-gray-800/50 py-8 px-6">
    <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center">
          <span className="text-white font-bold text-xs">P</span>
        </div>
        <span className="text-white/60 text-sm">Phakiti © {new Date().getFullYear()}</span>
      </div>
      <p className="text-xs text-white/40 text-center">
        Plataforma SaaS para operadores de microcrédito em Moçambique. Não constitui aconselhamento jurídico.
      </p>
      <p className="flex gap-4 text-xs">
        <Link to="/termos" className="text-white/60 hover:text-white">Termos e Condições</Link>
        <Link to="/privacidade" className="text-white/60 hover:text-white">Política de Privacidade</Link>
      </p>
    </div>
  </footer>
)

// Componente principal da Landing
export default function LandingPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <Navegacao />
      <Hero />
      <Funcionalidades />
      <Conformidade />
      <Planos />
      <Rodape />
    </main>
  )
}
