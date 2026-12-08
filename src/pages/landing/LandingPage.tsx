import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Building2,
  FileSpreadsheet,
  FileText,
  Menu,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SimboloPhakiti } from '@/components/marca'
import { AlternarTema } from '@/components/tema'

const LINKS = [
  ['#funcionalidades', 'Funcionalidades'],
  ['#como-funciona', 'Como funciona'],
  ['#conformidade', 'Conformidade'],
] as const

function Marca() {
  return (
    <a href="#topo" className="flex items-center gap-2">
      <SimboloPhakiti fundo className="h-9 w-9" />
      <span className="font-display text-lg font-bold tracking-wide text-marca">PHAKITI</span>
    </a>
  )
}

function Navegacao() {
  const [aberto, setAberto] = React.useState(false)
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Marca />
        <div className="hidden items-center gap-8 md:flex">
          {LINKS.map(([href, texto]) => (
            <a key={href} href={href} className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
              {texto}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <AlternarTema />
          <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
            <Link to="/login">Entrar</Link>
          </Button>
          <Button size="sm" asChild className="hidden sm:inline-flex">
            <Link to="/registar">Iniciar teste de 45 dias</Link>
          </Button>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border sm:hidden"
            onClick={() => setAberto((v) => !v)}
            aria-label={aberto ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={aberto}
          >
            {aberto ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>
      {aberto && (
        <div className="border-t border-border bg-card px-4 py-4 sm:hidden">
          <div className="flex flex-col gap-1">
            {LINKS.map(([href, texto]) => (
              <a key={href} href={href} onClick={() => setAberto(false)} className="rounded-md px-2 py-2 text-sm font-medium hover:bg-muted">
                {texto}
              </a>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
            <Button variant="outline" asChild>
              <Link to="/login">Entrar</Link>
            </Button>
            <Button asChild>
              <Link to="/registar">Teste 45 dias</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  )
}

const PASSOS = [
  { icone: UserPlus, titulo: 'Crie a conta', texto: 'Nome da instituição, o seu nome, email e palavra-passe. Sem cartão de crédito.' },
  {
    icone: Building2,
    titulo: 'Complete os dados da instituição',
    texto: 'NUIT, registo no Banco de Moçambique, contactos e morada. Depois, registe o dispositivo.',
  },
  {
    icone: FileSpreadsheet,
    titulo: 'Registe os clientes',
    texto: 'Um a um ou importando a sua lista de Excel, com verificação de BI, NUIT e telefone.',
  },
]

function Hero() {
  return (
    <section className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-5">
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-foreground">
            <ShieldCheck size={14} />
            Para operadores registados no Banco de Moçambique
          </span>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-balance md:text-5xl">
            Gestão de microcrédito feita para Moçambique
          </h1>
          <p className="max-w-xl text-base text-muted-foreground text-pretty">
            Plataforma SaaS para operadores de microcrédito: clientes, grupos solidários, crédito, pagamentos e cobranças
            num só lugar, desenhada com base nos Avisos 8, 9 e 10/GBM/2020.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link to="/registar">
                Iniciar teste de 45 dias
                <ArrowRight size={16} className="ml-2" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="mailto:demo@phakiti.mz">Pedir demonstração</a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">45 dias grátis · Sem cartão de crédito · Avisos antes do fim do teste</p>
        </div>

        <div id="como-funciona" className="scroll-mt-20 rounded-xl border border-border bg-background p-5 sm:p-6">
          <p className="font-display text-lg font-semibold">Comece em 3 passos</p>
          <ol className="mt-4 space-y-4">
            {PASSOS.map((p, i) => (
              <li key={p.titulo} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                  <p.icone size={18} />
                </span>
                <span>
                  <span className="block font-semibold">
                    {i + 1}. {p.titulo}
                  </span>
                  <span className="block text-sm text-muted-foreground">{p.texto}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

const FUNCIONALIDADES = [
  {
    icon: Users,
    titulo: 'Clientes e grupos solidários',
    descricao: 'Cadastro com BI, NUIT e documentos obrigatórios. Grupos com acta de constituição e termo de responsabilidade solidária.',
  },
  {
    icon: TrendingUp,
    titulo: 'Motor de crédito',
    descricao: 'Simulação em meticais pelos métodos flat, saldo devedor e Price, com TAN, TAEG e plano de amortização.',
  },
  {
    icon: FileText,
    titulo: 'Pagamentos e comprovativos',
    descricao: 'Comprovativo obrigatório, confirmação pelo caixa e alocação mora → juros → capital. Recibos numerados.',
  },
  {
    icon: ShieldCheck,
    titulo: 'Garantias',
    descricao: 'Hipoteca, penhor, veículo e fiança, com a certidão anexada e alerta antes do desembolso sem garantia.',
  },
  {
    icon: BarChart3,
    titulo: 'Relatórios e indicadores',
    descricao: 'PAR 30/60/90, carteira por classe de risco, mapa de atrasos e extracto do cliente em PDF e Excel.',
  },
  {
    icon: Smartphone,
    titulo: 'PC, tablet e telemóvel',
    descricao: 'Instalável como aplicação. Até 1 PC, 2 telemóveis e 1 tablet por utilizador, com aprovação de dispositivos.',
  },
]

function Funcionalidades() {
  return (
    <section id="funcionalidades" className="scroll-mt-16 py-14 md:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Tudo para gerir o microcrédito</h2>
          <p className="mt-3 text-muted-foreground">
            Do pedido à liquidação, passando pelo livro de reclamações e pelos relatórios para o Banco de Moçambique.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FUNCIONALIDADES.map((f) => (
            <article key={f.titulo} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/50">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                <f.icon size={20} />
              </span>
              <h3 className="mt-1 text-base font-semibold">{f.titulo}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{f.descricao}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

function Conformidade() {
  const itens = [
    { titulo: 'Livro de reclamações', texto: 'Electrónico, com prazos de 30+10 dias, alertas e relatório mensal para o Banco de Moçambique.' },
    { titulo: 'Classificação de risco', texto: 'Classes 1 a 5 com limiares configuráveis por instituição, alinhadas com o Aviso 10/GBM/2020.' },
    { titulo: 'Registo no BM', texto: 'O primeiro acesso pede o número de registo no Banco de Moçambique para activar a instituição.' },
  ]
  return (
    <section id="conformidade" className="scroll-mt-16 border-y border-border bg-muted/60 px-4 py-14 sm:px-6 md:py-20">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-foreground">
            <ShieldCheck size={14} />
            Conformidade legal
          </span>
          <h2 className="mt-4 font-display text-3xl font-bold tracking-tight md:text-4xl">Construído sobre a lei moçambicana</h2>
          <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
            Desenhado com base nos Avisos 8, 9 e 10/GBM/2020 do Banco de Moçambique, no Decreto n.º 57/2004 (Regulamento das
            Microfinanças) e na Lei n.º 20/2020.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {itens.map((i) => (
            <article key={i.titulo} className="rounded-lg border border-border bg-card p-5">
              <h3 className="text-base font-semibold">{i.titulo}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{i.texto}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

function ChamadaFinal() {
  return (
    <section className="px-4 py-14 sm:px-6 md:py-20">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 rounded-xl border-2 border-primary bg-card p-8 text-center">
        <h2 className="font-display text-3xl font-bold tracking-tight">Comece já o teste gratuito</h2>
        <p className="text-muted-foreground">
          45 dias grátis, sem cartão de crédito. Avisamos com 30, 15, 5, 3 e 1 dia de antecedência.
        </p>
        <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
          <Button size="lg" asChild>
            <Link to="/registar">
              Criar conta gratuita
              <ArrowRight size={16} className="ml-2" />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <a href="mailto:demo@phakiti.mz">Pedir demonstração</a>
          </Button>
        </div>
      </div>
    </section>
  )
}

function Rodape() {
  return (
    <footer className="bg-[#1a2c2f] px-4 py-8 text-[#f1f4f4] dark:bg-card dark:text-foreground sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-sm md:flex-row">
        <div className="flex items-center gap-2">
          <SimboloPhakiti fundo className="h-7 w-7 rounded-md p-0.5" />
          <span>© {new Date().getFullYear()} Phakiti Moçambique</span>
        </div>
        <p className="text-center text-xs text-[#cbe8ec] dark:text-muted-foreground">
          Plataforma SaaS para operadores de microcrédito em Moçambique. Não constitui aconselhamento jurídico.
        </p>
        <p className="flex gap-4 text-xs">
          <Link to="/termos" className="text-[#cbe8ec] hover:underline dark:text-muted-foreground">
            Termos e Condições
          </Link>
          <Link to="/privacidade" className="text-[#cbe8ec] hover:underline dark:text-muted-foreground">
            Política de Privacidade
          </Link>
        </p>
      </div>
    </footer>
  )
}

export default function LandingPage() {
  return (
    <div id="topo" className="min-h-dvh bg-background text-foreground">
      <Navegacao />
      <main>
        <Hero />
        <Funcionalidades />
        <Conformidade />
        <ChamadaFinal />
      </main>
      <Rodape />
    </div>
  )
}
