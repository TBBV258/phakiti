import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Building2,
  FileSpreadsheet,
  FileText,
  LockKeyhole,
  Menu,
  MessageCircle,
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
import { Decimal, formatMZN } from '@/lib/money'
import { calcularAmortizacao, type MetodoJuro } from '@/lib/amortizacao'

const LINKS = [
  ['#funcionalidades', 'Funcionalidades'],
  ['#simulador', 'Simulador'],
  ['#painel', 'Painel'],
  ['#conformidade', 'Conformidade'],
] as const

const WHATSAPP_DEMO =
  'https://wa.me/258847363979?text=' + encodeURIComponent('Olá, quero uma demonstração do Phakiti.')

// ---------------------------------------------------------------------------
// Utilitários de interacção
// ---------------------------------------------------------------------------

function semMovimento() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Actualiza --mx/--my para o foco de luz que segue o cursor. */
function useFocoCursor() {
  React.useEffect(() => {
    if (semMovimento()) return
    const raiz = document.documentElement
    const mover = (e: PointerEvent) => {
      raiz.style.setProperty('--mx', `${e.clientX}px`)
      raiz.style.setProperty('--my', `${e.clientY}px`)
    }
    window.addEventListener('pointermove', mover)
    return () => window.removeEventListener('pointermove', mover)
  }, [])
}

/** Posição do cursor dentro do cartão, para o brilho (.cartao-brilho). */
function brilhoNoCursor(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--cx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--cy', `${e.clientY - r.top}px`)
}

/** true quando o elemento entra no ecrã (uma só vez). */
function useVisivel<T extends Element>(limiar = 0.35) {
  const ref = React.useRef<T>(null)
  const [visivel, setVisivel] = React.useState(false)
  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting) {
          setVisivel(true)
          io.disconnect()
        }
      },
      { threshold: limiar },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [limiar])
  return [ref, visivel] as const
}

/** Contador animado de 0 até ao alvo. */
function Contador({ alvo, decimais = 0, sufixo = '', activo }: { alvo: number; decimais?: number; sufixo?: string; activo: boolean }) {
  const [valor, setValor] = React.useState(0)
  const estatico = semMovimento()
  React.useEffect(() => {
    if (!activo || estatico) return
    const inicio = performance.now()
    let id = 0
    const passo = (agora: number) => {
      const p = Math.min(1, (agora - inicio) / 1200)
      setValor(alvo * (1 - Math.pow(1 - p, 3)))
      if (p < 1) id = requestAnimationFrame(passo)
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }, [alvo, activo, estatico])
  const mostrado = activo && estatico ? alvo : valor
  return (
    <>
      {mostrado.toFixed(decimais).replace('.', ',')}
      {sufixo}
    </>
  )
}

// ---------------------------------------------------------------------------
// Secções
// ---------------------------------------------------------------------------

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
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Marca />
        <div className="hidden items-center gap-7 md:flex">
          {LINKS.map(([href, texto]) => (
            <a key={href} href={href} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              {texto}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <AlternarTema />
          <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
            <Link to="/login">Entrar</Link>
          </Button>
          <Button size="sm" asChild className="hidden rounded-full sm:inline-flex">
            <Link to="/registar">Teste grátis de 45 dias</Link>
          </Button>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border md:hidden"
            onClick={() => setAberto((v) => !v)}
            aria-label={aberto ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={aberto}
          >
            {aberto ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>
      {aberto && (
        <div className="border-t border-border bg-card px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {LINKS.map(([href, texto]) => (
              <a key={href} href={href} onClick={() => setAberto(false)} className="rounded-md px-2 py-2 text-sm font-medium hover:bg-muted">
                {texto}
              </a>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 sm:hidden">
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

/** Logótipo que se inclina na direcção do cursor, com moedas a flutuar. */
function PalcoLogo() {
  const [rot, setRot] = React.useState({ x: 0, y: 0 })
  const mover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (semMovimento()) return
    const r = e.currentTarget.getBoundingClientRect()
    setRot({ x: ((e.clientX - r.left) / r.width - 0.5) * 18, y: ((e.clientY - r.top) / r.height - 0.5) * -12 })
  }
  return (
    <div
      className="relative mx-auto grid aspect-square w-full max-w-[420px] place-items-center [perspective:900px]"
      onPointerMove={mover}
      onPointerLeave={() => setRot({ x: 0, y: 0 })}
      aria-hidden
    >
      <div
        className="grid h-[78%] w-[78%] place-items-center rounded-[2rem] border border-border bg-card shadow-[0_30px_80px_-30px] shadow-primary/40 transition-transform duration-150 ease-out"
        style={{ transform: `rotateY(${rot.x}deg) rotateX(${rot.y}deg)` }}
      >
        <SimboloPhakiti className="h-[62%] w-[62%] drop-shadow-xl" />
      </div>
      <span className="moeda left-[4%] top-[14%]">MT</span>
      <span className="moeda bottom-[12%] left-[10%] [animation-delay:-1.6s]">MT</span>
      <span className="moeda right-[4%] top-[30%] [animation-delay:-3.2s]">MT</span>
    </div>
  )
}

function Hero() {
  return (
    <section className="relative">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-12 sm:px-6 md:pb-20 md:pt-20 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="flex flex-col gap-6">
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-foreground">
            <ShieldCheck size={14} />
            Para operadores registados no Banco de Moçambique
          </span>
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Todo o seu <span className="texto-gradiente">microcrédito</span> numa única plataforma.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            Clientes, grupos solidários, empréstimos, pagamentos, cobranças, juros, prestações e relatórios — para
            operadores de microcrédito, cooperativas e associações, desenhado com base nos Avisos 8, 9 e 10/GBM/2020.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild className="rounded-full shadow-lg shadow-primary/25">
              <Link to="/registar">
                Iniciar teste de 45 dias
                <ArrowRight size={16} className="ml-2" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="rounded-full">
              <a href="#simulador">Experimentar o simulador</a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">45 dias grátis · Sem cartão de crédito · Avisos antes do fim do teste</p>
        </div>
        <PalcoLogo />
      </div>
    </section>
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

function ComoFunciona() {
  return (
    <section id="como-funciona" className="scroll-mt-16 border-y border-border bg-card/60 py-12">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 md:grid-cols-3">
        {PASSOS.map((p, i) => (
          <div key={p.titulo} className="flex gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary font-display font-bold text-primary-foreground">
              {i + 1}
            </span>
            <div>
              <p className="flex items-center gap-2 font-semibold">
                <p.icone size={16} className="text-primary" />
                {p.titulo}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{p.texto}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const FUNCIONALIDADES = [
  {
    icon: BarChart3,
    titulo: 'Painel com indicadores',
    descricao: 'Carteira activa, clientes, documentos por verificar e, com o crédito, PAR 30/60/90 e taxa de recuperação.',
    span: 'lg:col-span-4',
  },
  {
    icon: TrendingUp,
    titulo: 'Motor de crédito',
    descricao: 'Flat, saldo devedor e Price em meticais, com TAN, TAEG e FINC em PDF.',
    span: 'lg:col-span-2',
  },
  {
    icon: BellRing,
    titulo: 'Alertas de atraso',
    descricao: 'Saiba quem está em atraso e cobre na hora certa.',
    span: 'lg:col-span-2',
  },
  {
    icon: Users,
    titulo: 'Clientes e grupos solidários',
    descricao:
      'Cadastro com BI, NUIT e documentos obrigatórios. Grupos com acta de constituição e termo de responsabilidade solidária. Importação a partir de Excel.',
    span: 'lg:col-span-4',
  },
  {
    icon: FileText,
    titulo: 'Pagamentos e comprovativos',
    descricao: 'Comprovativo obrigatório, confirmação pelo caixa e alocação mora → juros → capital, com recibos numerados.',
    span: 'lg:col-span-3',
  },
  {
    icon: LockKeyhole,
    titulo: 'Utilizadores e dispositivos',
    descricao: 'Perfis de gestor, oficial, caixa e auditor. Cada acesso fica registado: sabe sempre quem alterou o quê e quando.',
    span: 'lg:col-span-3',
  },
]

function Funcionalidades() {
  return (
    <section id="funcionalidades" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight md:text-5xl">Tudo o que a sua carteira precisa.</h2>
          <p className="mt-4 text-muted-foreground">
            Menos folhas de Excel, mais controlo sobre cada empréstimo — do pedido à última prestação.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {FUNCIONALIDADES.map((f) => (
            <article
              key={f.titulo}
              onPointerMove={brilhoNoCursor}
              className={`cartao-brilho flex flex-col gap-2 rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary ${f.span}`}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                <f.icon size={22} />
              </span>
              <h3 className="mt-2 font-display text-xl font-bold">{f.titulo}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{f.descricao}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

const INICIO_SIMULACAO = new Date(2026, 0, 1)

const METODOS: { valor: MetodoJuro; nome: string }[] = [
  { valor: 'price', nome: 'Price' },
  { valor: 'flat', nome: 'Flat' },
  { valor: 'saldo_devedor', nome: 'Saldo devedor' },
]

function Deslizador({
  rotulo,
  valor,
  texto,
  ...props
}: { rotulo: string; valor: number; texto: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  const id = React.useId()
  return (
    <div>
      <label htmlFor={id} className="mb-2 flex justify-between gap-3 font-semibold">
        {rotulo}
        <span className="font-mono text-primary">{texto}</span>
      </label>
      <input id={id} type="range" value={valor} className="h-7 w-full accent-[var(--primary)]" {...props} />
    </div>
  )
}

function Simulador() {
  const [valor, setValor] = React.useState(50000)
  const [prazo, setPrazo] = React.useState(12)
  const [juro, setJuro] = React.useState(5)
  const [metodo, setMetodo] = React.useState<MetodoJuro>('price')

  // Mesmo motor (decimal.js) usado na aplicação; as datas não são mostradas
  const plano = React.useMemo(
    () => calcularAmortizacao(metodo, new Decimal(valor), new Decimal(juro).div(100), prazo, INICIO_SIMULACAO, 'mensal'),
    [valor, prazo, juro, metodo],
  )
  const maior = plano.prestacoes.reduce((m, p) => Decimal.max(m, p.total), new Decimal(0))
  const primeira = plano.prestacoes[0]

  return (
    <section id="simulador" className="scroll-mt-16 border-y border-border bg-card/60 py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="max-w-xl font-display text-3xl font-bold tracking-tight md:text-5xl">Simule um crédito em segundos.</h2>
        <p className="mt-4 max-w-2xl text-muted-foreground">É assim que o Phakiti calcula prestações e juros. Mova os controlos.</p>

        <div className="mt-10 grid items-center gap-10 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="inline-flex rounded-full border border-border bg-background p-1" role="group" aria-label="Método de cálculo">
              {METODOS.map((m) => (
                <button
                  key={m.valor}
                  type="button"
                  onClick={() => setMetodo(m.valor)}
                  aria-pressed={metodo === m.valor}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    metodo === m.valor ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {m.nome}
                </button>
              ))}
            </div>
            <Deslizador
              rotulo="Valor do crédito"
              valor={valor}
              texto={formatMZN(valor)}
              min={5000}
              max={500000}
              step={1000}
              onChange={(e) => setValor(Number(e.target.value))}
            />
            <Deslizador
              rotulo="Prazo"
              valor={prazo}
              texto={`${prazo} meses`}
              min={3}
              max={36}
              onChange={(e) => setPrazo(Number(e.target.value))}
            />
            <Deslizador
              rotulo="Juro mensal"
              valor={juro}
              texto={`${String(juro).replace('.', ',')}% ao mês`}
              min={1}
              max={15}
              step={0.5}
              onChange={(e) => setJuro(Number(e.target.value))}
            />
          </div>

          <div className="rounded-3xl border border-border bg-background p-6 sm:p-8">
            <p className="text-sm text-muted-foreground">{metodo === 'saldo_devedor' ? '1.ª prestação mensal' : 'Prestação mensal'}</p>
            <p className="font-display text-4xl font-bold tracking-tight text-primary sm:text-5xl">{formatMZN(primeira.total)}</p>
            <div className="mt-6 flex h-28 items-end gap-[3px]" aria-label="Capital e juros em cada prestação">
              {plano.prestacoes.map((p) => (
                <div
                  key={p.numero}
                  title={`Prestação ${p.numero}: capital ${formatMZN(p.capital)}, juros ${formatMZN(p.juros)}`}
                  className="flex min-w-[3px] flex-1 flex-col justify-end overflow-hidden rounded-t-[3px] bg-dourado"
                  style={{ height: `${p.total.div(maior).mul(100).toFixed(2)}%` }}
                >
                  <div className="rounded-t-[3px] bg-primary" style={{ height: `${p.capital.div(p.total).mul(100).toFixed(2)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              <span>
                Total a pagar: <b className="text-foreground">{formatMZN(plano.totalPagar)}</b>
              </span>
              <span>
                Juros: <b className="text-foreground">{formatMZN(plano.totalJuros)}</b>
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-sm bg-primary" /> Capital
              </span>
              <span className="flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-sm bg-dourado" /> Juros
              </span>
              <span className="ml-auto">Simulação indicativa, sem encargos nem impostos.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

const BARRAS = [40, 52, 48, 61, 58, 70, 66, 78, 74, 85, 90, 96]
const ALERTAS = [
  ['Cliente A · prestação 4/12', '3 dias'],
  ['Grupo solidário B', '7 dias'],
  ['Cliente C · prestação 2/6', '12 dias'],
  ['Associação D', '15 dias'],
]
const INDICADORES = [
  { alvo: 4.8, d: 1, s: '', rotulo: 'Milhões MT em carteira' },
  { alvo: 94, d: 0, s: '%', rotulo: 'Recuperação' },
  { alvo: 23, d: 0, s: '', rotulo: 'Prestações vencidas' },
]

function PainelIlustrativo() {
  const [ref, visivel] = useVisivel<HTMLDivElement>()
  return (
    <section id="painel" className="scroll-mt-16 py-16 md:py-24">
      <div ref={ref} className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="max-w-xl font-display text-3xl font-bold tracking-tight md:text-5xl">Veja a carteira de relance.</h2>
        <p className="mt-4 text-muted-foreground">Exemplo ilustrativo do painel, com dados fictícios.</p>
        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          <article onPointerMove={brilhoNoCursor} className="cartao-brilho rounded-2xl border border-border bg-card p-6 lg:col-span-2">
            <div className="grid grid-cols-3 gap-3">
              {INDICADORES.map((k) => (
                <div key={k.rotulo} className="rounded-xl border border-border bg-background p-3 sm:p-4">
                  <b className="block font-display text-2xl tracking-tight sm:text-3xl">
                    <Contador alvo={k.alvo} decimais={k.d} sufixo={k.s} activo={visivel} />
                  </b>
                  <span className="text-xs text-muted-foreground sm:text-sm">{k.rotulo}</span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex h-32 items-end gap-2">
              {BARRAS.map((h, i) => (
                <i
                  key={i}
                  className="flex-1 rounded-t-lg rounded-b-sm bg-gradient-to-t from-primary to-dourado transition-[height] duration-1000 ease-out"
                  style={{ height: visivel ? `${h}%` : '0%', transitionDelay: `${i * 70}ms` }}
                />
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">Cobranças dos últimos 12 meses</p>
          </article>
          <article onPointerMove={brilhoNoCursor} className="cartao-brilho rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-xl font-bold">Alertas</h3>
            <ul className="mt-3">
              {ALERTAS.map(([quem, atraso]) => (
                <li key={quem} className="flex justify-between gap-3 border-t border-border py-2.5 text-sm">
                  <span>{quem}</span>
                  <em className="whitespace-nowrap font-semibold not-italic text-destructive">{atraso}</em>
                </li>
              ))}
            </ul>
          </article>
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
    <section id="conformidade" className="scroll-mt-16 border-y border-border bg-card/60 px-4 py-16 sm:px-6 md:py-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-foreground">
            <ShieldCheck size={14} />
            Segurança e conformidade
          </span>
          <h2 className="mt-4 font-display text-3xl font-bold tracking-tight md:text-5xl">Construído sobre a lei moçambicana</h2>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
            Desenhado com base nos Avisos 8, 9 e 10/GBM/2020 do Banco de Moçambique, no Decreto n.º 57/2004 (Regulamento das
            Microfinanças) e na Lei n.º 20/2020.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {itens.map((i) => (
            <article
              key={i.titulo}
              onPointerMove={brilhoNoCursor}
              className="cartao-brilho rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary"
            >
              <h3 className="font-display text-lg font-bold">{i.titulo}</h3>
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
    <section className="px-4 py-16 sm:px-6 md:py-24">
      <div className="mx-auto max-w-5xl rounded-[2rem] bg-gradient-to-br from-[#1a4a4f] to-[#006066] px-6 py-16 text-center text-white sm:py-20">
        <h2 className="mx-auto max-w-xl font-display text-3xl font-bold tracking-tight md:text-5xl">
          Pronto para organizar a sua carteira?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-white/85">
          45 dias grátis, sem cartão de crédito. Ou fale connosco e veja o Phakiti a funcionar com os dados da sua instituição.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button size="lg" asChild className="rounded-full bg-white text-[#0f2a33] hover:bg-white/90">
            <Link to="/registar">
              Criar conta gratuita
              <ArrowRight size={16} className="ml-2" />
            </Link>
          </Button>
          <Button
            size="lg"
            variant="outline"
            asChild
            className="rounded-full border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white"
          >
            <a href={WHATSAPP_DEMO} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16} className="mr-2" />
              Pedir demonstração
            </a>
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
        <p className="flex items-center gap-1.5 text-center text-xs text-[#cbe8ec] dark:text-muted-foreground">
          <Smartphone size={14} /> Funciona no PC, tablet e telemóvel. Não constitui aconselhamento jurídico.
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
  useFocoCursor()
  return (
    <div id="topo" className="landing-raiz relative min-h-dvh overflow-x-clip bg-background text-foreground">
      <div className="landing-foco" aria-hidden />
      <div className="relative z-10">
        <Navegacao />
        <main>
          <Hero />
          <ComoFunciona />
          <Funcionalidades />
          <Simulador />
          <PainelIlustrativo />
          <Conformidade />
          <ChamadaFinal />
        </main>
        <Rodape />
      </div>
    </div>
  )
}
