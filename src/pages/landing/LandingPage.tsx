import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, Menu, MessageCircle, Wifi, WifiOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SimboloPhakiti } from '@/components/marca'
import { AlternarTema } from '@/components/tema'
import { cn } from '@/lib/utils'
import { registarEvento } from '@/lib/estatisticas'
import { Decimal, formatMZN } from '@/lib/money'
import { calcularAmortizacao, type MetodoJuro } from '@/lib/amortizacao'
import { formatarPercentagem } from '@/lib/formatos'

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

const LINKS = [
  ['#percurso', 'Como funciona'],
  ['#funcionalidades', 'Funcionalidades'],
  ['#simulador', 'Simulador'],
  ['#conformidade', 'Conformidade'],
] as const

const WHATSAPP_DEMO =
  'https://wa.me/258847363979?text=' + encodeURIComponent('Olá, quero uma demonstração do Phakiti.')

const HERO = {
  titulo: ['Empreste, cobre', 'e preste contas.'],
  texto:
    'O Phakiti acompanha cada empréstimo do pedido à última prestação. Feito para operadores de microcrédito, cooperativas e associações em Moçambique.',
  accao: 'Iniciar teste de 45 dias',
  secundaria: 'Ver um empréstimo do início ao fim',
  nota: 'Sem cartão de crédito',
}

// Empréstimo fictício que o scroll percorre
const EXEMPLO = { capital: 50000, taxaMensal: 0.05, prestacoes: 12, falha: 7, diasAtraso: 12 }

const CAPITULOS = [
  {
    titulo: 'O cliente pede 50 000 MT.',
    texto: 'BI, NUIT, documentos e garantias ficam no processo antes de alguém aprovar.',
  },
  {
    titulo: 'O dinheiro sai e o plano fica feito.',
    texto: 'Doze prestações iguais. O dourado são juros, o verde é capital. A ficha FINC sai em PDF.',
  },
  {
    titulo: 'Cada pagamento traz o seu comprovativo.',
    texto: 'O caixa confirma, o recibo sai numerado, em original e duplicado, e o valor por receber desce.',
  },
  {
    titulo: 'A 7.ª prestação falha.',
    texto: 'O empréstimo passa para a cobrança. Registe os contactos e as promessas, ou faça um acordo de pagamento.',
  },
  {
    titulo: 'O cliente regulariza e continua.',
    texto: 'O que entra paga primeiro a mora, depois os juros e só depois o capital.',
  },
  {
    titulo: 'Empréstimo liquidado.',
    texto: 'Fica a história completa: quem aprovou, quem recebeu e quando.',
  },
]

const FUNCIONALIDADES = {
  titulo: 'Seis trabalhos que saem das folhas de Excel.',
  itens: [
    {
      titulo: 'Clientes e grupos solidários',
      texto: 'Cadastro com verificação de BI, NUIT e telefone. Já tem uma lista? Importe-a do Excel.',
      detalhe: 'Acta de constituição, termo de responsabilidade solidária',
    },
    {
      titulo: 'Cálculo do crédito',
      texto: 'Escolha o método de cada produto e veja TAN e TAEG antes de assinar.',
      detalhe: 'Flat, saldo devedor, Price',
    },
    {
      titulo: 'Pagamentos',
      texto: 'Nenhum pagamento entra sem comprovativo, e nenhum se apaga: as correcções fazem-se por estorno.',
      detalhe: 'Recibos numerados em PDF',
    },
    {
      titulo: 'Cobrança',
      texto: 'Quem está em atraso, há quantos dias e o que ficou combinado na última chamada.',
      detalhe: 'Contactos, promessas, acordos, renegociações',
    },
    {
      titulo: 'Relatórios',
      texto: 'Carteira por classe de risco e por produto, mapa de atrasos e mapa de recebimentos.',
      detalhe: 'PDF e Excel',
    },
    {
      titulo: 'Utilizadores e dispositivos',
      texto: 'Cada pessoa vê o que o seu perfil permite, e cada alteração fica com nome e hora.',
      detalhe: 'Por utilizador: 1 PC, 2 telemóveis, 1 tablet',
    },
  ],
}

const OFFLINE = {
  titulo: 'A internet cai. O balcão continua aberto.',
  texto:
    'Sem ligação, pode consultar o que já abriu, registar clientes e receber pagamentos com comprovativo. Fica tudo guardado no dispositivo e segue quando a rede voltar, sem duplicar.',
  nota: 'Aprovar empréstimos, confirmar pagamentos e renegociar exigem ligação.',
  operacoes: ['Novo cliente', 'Pagamento com comprovativo', 'Documento do cliente'],
}

// TODO(confirmar): números e redacção dos avisos com o jurídico antes do lançamento.
const CONFORMIDADE = {
  titulo: 'Desenhado a partir da lei moçambicana.',
  texto:
    'Avisos 8, 9 e 10/GBM/2020 do Banco de Moçambique, Decreto n.º 57/2004 (Regulamento das Microfinanças) e Lei n.º 20/2020.',
  itens: [
    {
      titulo: 'Livro de reclamações',
      texto: 'Electrónico, com prazos de 30+10 dias, alertas e relatório mensal para o Banco de Moçambique.',
    },
    {
      titulo: 'Classificação de risco',
      texto: 'Classes 1 a 5, com limiares configuráveis por instituição, alinhadas com o Aviso 10/GBM/2020.',
    },
    {
      titulo: 'Registo no Banco de Moçambique',
      texto: 'O primeiro acesso pede o número de registo para activar a instituição.',
    },
  ],
}

const FECHO = {
  titulo: 'Comece hoje. Decida daqui a 45 dias.',
  passos: [
    ['Crie a conta', 'Nome da instituição, o seu nome, email e palavra-passe.'],
    ['Complete os dados', 'NUIT, registo no Banco de Moçambique, contactos e morada.'],
    ['Traga os clientes', 'Um a um, ou todos de uma vez a partir do Excel.'],
  ],
  accao: 'Criar conta gratuita',
  secundaria: 'Pedir demonstração no WhatsApp',
}

const ANO = new Date().getFullYear()

// ---------------------------------------------------------------------------
// Percurso: o scroll percorre um empréstimo fictício
// ---------------------------------------------------------------------------

type Intervalo = readonly [number, number]

const SAIDA_HERO: Intervalo = [0.03, 0.1]
const BARRAS_ENCOLHEM: Intervalo = [0.04, 0.13]
const BARRAS_CRESCEM: Intervalo = [0.26, 0.36]
const PAGAMENTOS: Intervalo = [0.4, 0.56]
const ATRASO: Intervalo = [0.59, 0.69]
const RETOMA: Intervalo = [0.75, 0.88]
const INICIO_CAPITULOS = [0.11, 0.25, 0.38, 0.58, 0.73, 0.9]
const TRANSICAO = 0.02

const limitar = (x: number) => Math.min(1, Math.max(0, x))
const progresso = (p: number, [a, b]: Intervalo) => limitar((p - a) / (b - a))
const suave = (x: number) => x * x * (3 - 2 * x)
const desacelerar = (x: number) => 1 - (1 - x) ** 3

const PLANO = calcularAmortizacao(
  'price',
  new Decimal(EXEMPLO.capital),
  new Decimal(EXEMPLO.taxaMensal),
  EXEMPLO.prestacoes,
  new Date(2026, 0, 1),
  'mensal'
)
const N = EXEMPLO.prestacoes
const IDX_FALHA = EXEMPLO.falha - 1

function porReceber(pagas: number): Decimal {
  return PLANO.prestacoes.reduce(
    (resto, p, i) => resto.minus(p.total.mul(limitar(pagas - i).toFixed(4))),
    PLANO.totalPagar
  )
}

function Percurso() {
  const ref = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const raiz = ref.current
    if (!raiz) return
    const um = <T extends HTMLElement>(s: string) => raiz.querySelector<T>(s)!
    const todos = (s: string) => [...raiz.querySelectorAll<HTMLElement>(s)]

    const hero = um('[data-hero]')
    const leitura = um('[data-leitura]')
    const campo = um('[data-campo]')
    const valor = um('[data-valor]')
    const estado = um('[data-estado]')
    const capitulos = todos('[data-capitulo]')
    const barras = todos('[data-barra]')
    const pagos = todos('[data-pago]')
    const falha = um('[data-falha]')

    const desenhar = (p: number) => {
      const h = suave(progresso(p, SAIDA_HERO))
      hero.style.opacity = String(1 - h)
      hero.style.transform = `translate3d(0, ${-h * 48}px, 0)`
      hero.style.visibility = h === 1 ? 'hidden' : 'visible'

      const l = suave(progresso(p, [0.1, 0.14]))
      leitura.style.opacity = String(l)
      campo.style.setProperty('--cresce', String(l))

      capitulos.forEach((c, i) => {
        const ini = INICIO_CAPITULOS[i]
        const seg = INICIO_CAPITULOS[i + 1]
        const entra = desacelerar(progresso(p, [ini, ini + TRANSICAO]))
        const sai = seg === undefined ? 0 : progresso(p, [seg - TRANSICAO, seg])
        c.style.opacity = String(entra * (1 - sai))
        c.style.transform = `translate3d(0, ${(1 - entra) * 20 - sai * 20}px, 0)`
      })

      const encolhe = suave(progresso(p, BARRAS_ENCOLHEM))
      const onda = progresso(p, BARRAS_CRESCEM) * (N + 3)
      barras.forEach((b, i) => {
        const altura = 1 - encolhe * 0.96 + 0.96 * desacelerar(limitar((onda - i) / 4))
        b.style.setProperty('--h', String(p < BARRAS_CRESCEM[0] ? 1 - encolhe * 0.96 : Math.min(1, altura)))
      })

      const pagas = progresso(p, PAGAMENTOS) * IDX_FALHA + progresso(p, RETOMA) * (N - IDX_FALHA)
      pagos.forEach((b, i) => {
        const cheio = Math.max(1 - progresso(p, [0.02, 0.1]), limitar(pagas - i))
        b.style.clipPath = `inset(${(1 - cheio) * 100}% 0 0 0)`
      })

      const dias = Math.round(progresso(p, ATRASO) * EXEMPLO.diasAtraso)
      const emAtraso = p >= ATRASO[0] && pagas <= IDX_FALHA
      falha.style.opacity = emAtraso ? '1' : String(p < ATRASO[0] ? 0 : 1 - limitar(pagas - IDX_FALHA))

      valor.textContent = formatMZN(p < BARRAS_CRESCEM[0] ? 0 : porReceber(pagas))
      const texto =
        p < BARRAS_CRESCEM[0]
          ? 'Pedido em análise'
          : emAtraso && dias > 0
            ? `${dias} ${dias === 1 ? 'dia' : 'dias'} em atraso`
            : `${Math.floor(pagas + 1e-4)} de ${N} prestações pagas`
      if (estado.textContent !== texto) estado.textContent = texto
      estado.dataset.atraso = String(emAtraso && dias > 0)
    }

    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)')
    const alvo = () => {
      const r = raiz.getBoundingClientRect()
      return limitar(-r.top / Math.max(1, r.height - window.innerHeight))
    }
    let actual = alvo()
    let quadro = 0
    desenhar(actual)

    const passo = () => {
      quadro = 0
      const a = alvo()
      const d = a - actual
      actual = reduzido.matches || Math.abs(d) < 4e-4 ? a : actual + d * 0.16
      desenhar(actual)
      if (actual !== a) pedir()
    }
    const pedir = () => {
      quadro ||= requestAnimationFrame(passo)
    }

    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    return () => {
      cancelAnimationFrame(quadro)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
    }
  }, [])

  return (
    <section ref={ref} data-petroleo className="percurso petroleo relative bg-background text-foreground">
      <span id="percurso" className="percurso-ancora" aria-hidden />
      <div className="sticky top-0 flex h-svh flex-col overflow-hidden pt-16">
        <div className="relative mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6">
          <div data-hero className="absolute inset-x-4 top-[4svh] z-10 sm:inset-x-6 lg:top-[7svh]">
            <h1 className="percurso-titulo font-display font-bold">
              {HERO.titulo[0]} <br />
              {HERO.titulo[1]}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
              {HERO.texto}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button size="lg" asChild className="rounded-full bg-dourado text-[#2b2000] hover:bg-dourado/90">
                <Link to="/registar" onClick={() => registarEvento('Iniciar teste', { local: 'topo' })}>
                  {HERO.accao}
                  <ArrowRight size={16} className="ml-2" />
                </Link>
              </Button>
              <a
                href="#percurso"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium underline-offset-4 hover:underline"
              >
                {HERO.secundaria}
                <ArrowDown size={16} />
              </a>
            </div>
            <p className="mt-3 hidden text-sm text-muted-foreground sm:block">{HERO.nota}</p>
          </div>

          <div className="absolute inset-x-4 top-[4svh] grid gap-4 sm:inset-x-6 lg:top-[7svh] lg:grid-cols-[1.25fr_1fr] lg:gap-16">
            <ol className="percurso-capitulos relative">
              {CAPITULOS.map((c) => (
                <li key={c.titulo} data-capitulo className="absolute inset-0">
                  <h2 className="max-w-xl font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] text-balance sm:text-5xl">
                    {c.titulo}
                  </h2>
                  <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
                    {c.texto}
                  </p>
                </li>
              ))}
            </ol>
            <div data-leitura aria-hidden className="lg:text-right">
              <p className="text-sm text-muted-foreground">Por receber</p>
              <p
                data-valor
                className="mt-1 whitespace-nowrap font-display text-3xl font-bold tracking-[-0.03em] tabular-nums sm:text-5xl"
              />
              <p data-estado className="percurso-estado mt-3 text-sm font-medium" />
              <p className="mt-1 text-xs text-muted-foreground">Exemplo fictício: Price, 5% ao mês</p>
            </div>
          </div>
        </div>

        <div data-campo aria-hidden className="percurso-campo mx-auto w-full max-w-7xl px-4 sm:px-6">
          {PLANO.prestacoes.map((p, i) => {
            const corte = `${p.juros.div(p.total).mul(100).toFixed(2)}%`
            const fundo = { background: `linear-gradient(to bottom, var(--dourado) ${corte}, var(--barra) ${corte})` }
            return (
              <div key={p.numero} className="flex min-w-0 flex-1 flex-col justify-end">
                <div data-barra className="percurso-barra">
                  <i className="absolute inset-0 opacity-[0.22]" style={fundo} />
                  <i data-pago className="absolute inset-0" style={fundo} />
                  {i === IDX_FALHA && <i data-falha className="absolute inset-0 bg-destructive" />}
                </div>
                <span className="percurso-numero font-mono">{p.numero}</span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Peças comuns
// ---------------------------------------------------------------------------

/** Verdadeiro enquanto o topo da janela está sobre uma secção petróleo. */
function useSobrePetroleo() {
  const [sobre, definir] = useState(true)
  useEffect(() => {
    const medir = () =>
      definir(
        [...document.querySelectorAll('[data-petroleo]')].some((s) => {
          const r = s.getBoundingClientRect()
          return r.top <= 32 && r.bottom > 32
        })
      )
    medir()
    window.addEventListener('scroll', medir, { passive: true })
    window.addEventListener('resize', medir)
    return () => {
      window.removeEventListener('scroll', medir)
      window.removeEventListener('resize', medir)
    }
  }, [])
  return sobre
}

function Revelar({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add('visivel')
          obs.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px' }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <div ref={ref} className={cn('revelar', className)}>
      {children}
    </div>
  )
}

function Cabecalho() {
  const [aberto, setAberto] = useState(false)
  const petroleo = useSobrePetroleo()
  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 bg-background text-foreground transition-colors duration-300',
        petroleo && 'petroleo'
      )}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6" aria-label="Principal">
        <a href="#topo" className="flex items-center gap-2">
          <SimboloPhakiti fundo className="h-9 w-9" />
          <span className="font-display text-lg font-bold tracking-wide text-marca">PHAKITI</span>
        </a>
        <div className="hidden items-center gap-7 lg:flex">
          {LINKS.map(([href, nome]) => (
            <a
              key={href}
              href={href}
              className="rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
            >
              {nome}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <AlternarTema className="rounded-full bg-transparent" />
          <Button variant="ghost" size="sm" asChild className="hidden rounded-full sm:inline-flex">
            <Link to="/login">Entrar</Link>
          </Button>
          <Button size="sm" asChild className="hidden rounded-full px-4 sm:inline-flex">
            <Link to="/registar" onClick={() => registarEvento('Iniciar teste', { local: 'cabecalho' })}>Teste grátis</Link>
          </Button>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border lg:hidden"
            onClick={() => setAberto((v) => !v)}
            aria-controls="menu-movel"
            aria-label={aberto ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={aberto}
          >
            {aberto ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>
      {aberto && (
        <div id="menu-movel" className="border-t border-border px-4 pb-5 pt-3 lg:hidden">
          {LINKS.map(([href, nome]) => (
            <a key={href} href={href} onClick={() => setAberto(false)} className="block py-3 font-medium">
              {nome}
            </a>
          ))}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
            <Button variant="outline" asChild className="rounded-full">
              <Link to="/login">Entrar</Link>
            </Button>
            <Button asChild className="rounded-full">
              <Link to="/registar" onClick={() => registarEvento('Iniciar teste', { local: 'menu' })}>Teste grátis</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  )
}

// ---------------------------------------------------------------------------
// Secções
// ---------------------------------------------------------------------------

function Funcionalidades() {
  return (
    <section id="funcionalidades" className="entra-inclinada scroll-mt-16 bg-background py-16 md:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="landing-titulo max-w-3xl font-display font-bold">{FUNCIONALIDADES.titulo}</h2>
        <div className="mt-12 md:mt-16">
          {FUNCIONALIDADES.itens.map((f) => (
            <Revelar key={f.titulo}>
              <article className="grid gap-x-10 gap-y-2 border-t border-border py-7 md:grid-cols-[1fr_1.25fr_0.9fr] md:items-baseline">
                <h3 className="font-display text-2xl font-bold tracking-[-0.02em]">{f.titulo}</h3>
                <p className="max-w-lg leading-relaxed text-muted-foreground">{f.texto}</p>
                <p className="text-sm font-medium text-primary md:text-right">{f.detalhe}</p>
              </article>
            </Revelar>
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
}: { rotulo: string; valor: number; texto: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-2 flex justify-between gap-3 font-semibold">
        {rotulo}
        <span className="font-mono text-primary">{texto}</span>
      </label>
      <input id={id} type="range" value={valor} aria-valuetext={texto} className="h-11 w-full cursor-pointer accent-[var(--primary)]" {...props} />
    </div>
  )
}

function Simulador() {
  const [valor, setValor] = useState(50000)
  const [meses, setMeses] = useState(12)
  const [juro, setJuro] = useState(5)
  const [metodo, setMetodo] = useState<MetodoJuro>('price')

  const plano = useMemo(
    () =>
      calcularAmortizacao(metodo, new Decimal(valor), new Decimal(juro).div(100), meses, INICIO_SIMULACAO, 'mensal'),
    [valor, meses, juro, metodo]
  )
  const maior = plano.prestacoes.reduce((m, p) => Decimal.max(m, p.total), new Decimal(0))
  const primeira = plano.prestacoes[0]

  return (
    <section id="simulador" className="entra-inclinada scroll-mt-16 bg-card py-16 md:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="landing-titulo max-w-2xl font-display font-bold">Simule um crédito em segundos.</h2>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          É assim que o Phakiti calcula prestações e juros. Mova os controlos.
        </p>
        <div className="mt-12 grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="space-y-6">
            <div
              className="inline-flex rounded-full border border-border bg-background p-1"
              role="group"
              aria-label="Método de cálculo"
            >
              {METODOS.map((m) => (
                <button
                  key={m.valor}
                  type="button"
                  onClick={() => setMetodo(m.valor)}
                  aria-pressed={metodo === m.valor}
                  className={cn(
                    'min-h-11 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9',
                    metodo === m.valor
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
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
              valor={meses}
              texto={`${meses} meses`}
              min={3}
              max={36}
              onChange={(e) => setMeses(Number(e.target.value))}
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

          <div className="rounded-[28px] bg-background p-6 sm:p-8">
            <p className="text-sm text-muted-foreground">
              {metodo === 'saldo_devedor' ? '1.ª prestação mensal' : 'Prestação mensal'}
            </p>
            <p className="whitespace-nowrap font-display text-3xl font-bold tracking-[-0.03em] tabular-nums text-primary sm:text-5xl">
              {formatMZN(primeira.total)}
            </p>
            <div className="mt-10 flex h-36 items-end gap-1" aria-label="Capital e juros em cada prestação">
              {plano.prestacoes.map((p) => (
                <div
                  key={p.numero}
                  title={`Prestação ${p.numero}: capital ${formatMZN(p.capital)}, juros ${formatMZN(p.juros)}`}
                  className="flex simulador-barra min-w-[3px] flex-1 flex-col justify-end bg-dourado"
                  style={{ height: `${p.total.div(maior).mul(100).toFixed(2)}%` }}
                >
                  <div className="bg-primary" style={{ height: `${p.capital.div(p.total).mul(100).toFixed(2)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              <span>
                Total a pagar: <b className="text-foreground">{formatMZN(plano.totalPagar)}</b>
              </span>
              <span>
                Juros: <b className="text-foreground">{formatMZN(plano.totalJuros)}</b>
              </span>
            </div>
            <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              <span>
                TAN: <b className="text-foreground">{formatarPercentagem(plano.tan.toString(), 1)}</b>
              </span>
              <span title="Taxa Anual Efectiva Global: custo anual do crédito, sem comissões nem impostos">
                TAEG: <b className="text-foreground">{plano.taeg.toFixed(1).replace('.', ',')}%</b>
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

function SemLigacao() {
  const [ligado, setLigado] = useState(false)
  const Icone = ligado ? Wifi : WifiOff
  return (
    <section className="bg-background py-16 md:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
        <Revelar>
          <h2 className="landing-titulo font-display font-bold">{OFFLINE.titulo}</h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground text-pretty">{OFFLINE.texto}</p>
          <p className="mt-4 max-w-xl text-sm text-muted-foreground">{OFFLINE.nota}</p>
        </Revelar>
        <Revelar>
          <div className="rounded-[28px] bg-card p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <p className="flex items-center gap-3 font-semibold" aria-live="polite">
                <Icone size={20} className={ligado ? 'text-primary' : 'text-destructive'} />
                {ligado ? 'Ligação reposta' : 'Sem ligação'}
              </p>
              <Button variant="outline" size="sm" className="rounded-full px-4" onClick={() => setLigado((v) => !v)}>
                {ligado ? 'Cortar a rede' : 'Repor a rede'}
              </Button>
            </div>
            <ul className="mt-6">
              {OFFLINE.operacoes.map((o, i) => (
                <li key={o} className="flex items-center justify-between gap-4 border-t border-border py-4">
                  <span>{o}</span>
                  <span
                    className={cn(
                      'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-300',
                      ligado ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
                    )}
                    style={{ transitionDelay: ligado ? `${i * 220}ms` : '0ms' }}
                  >
                    {ligado ? 'Enviado' : 'Guardado aqui'}
                  </span>
                </li>
              ))}
            </ul>
            <p className="border-t border-border pt-4 text-xs text-muted-foreground">Demonstração. Nada é enviado.</p>
          </div>
        </Revelar>
      </div>
    </section>
  )
}

function Conformidade() {
  return (
    <section id="conformidade" className="entra-inclinada scroll-mt-16 bg-card py-16 md:pb-40 md:pt-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <h2 className="landing-titulo font-display font-bold">{CONFORMIDADE.titulo}</h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground text-pretty">{CONFORMIDADE.texto}</p>
        </div>
        <dl>
          {CONFORMIDADE.itens.map((c) => (
            <Revelar key={c.titulo} className="border-t border-border py-6">
              <dt className="font-display text-xl font-bold tracking-[-0.02em]">{c.titulo}</dt>
              <dd className="mt-2 max-w-lg leading-relaxed text-muted-foreground">{c.texto}</dd>
            </Revelar>
          ))}
        </dl>
      </div>
    </section>
  )
}

/** Nome da marca esticado à largura do contentor. */
function MarcaLarga() {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const pai = el?.parentElement
    if (!el || !pai) return
    const ajustar = () => {
      el.style.fontSize = '100px'
      el.style.fontSize = `${(100 * pai.clientWidth) / Math.max(1, el.offsetWidth)}px`
    }
    ajustar()
    document.fonts?.ready.then(ajustar)
    const obs = new ResizeObserver(ajustar)
    obs.observe(pai)
    return () => obs.disconnect()
  }, [])
  return (
    <div className="overflow-hidden" aria-hidden>
      <span ref={ref} className="landing-marca font-display font-extrabold text-[var(--marca-larga)]">
        PHAKITI
      </span>
    </div>
  )
}

function Fecho() {
  return (
    <section data-petroleo className="entra-inclinada petroleo bg-background pt-16 text-foreground md:pt-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="landing-titulo max-w-3xl font-display font-bold">{FECHO.titulo}</h2>
        <ol className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
          {FECHO.passos.map(([titulo, texto], i) => (
            <li key={titulo} className="border-t border-border pt-5">
              <h3 className="font-display text-xl font-bold tracking-[-0.02em]">
                {i + 1}. {titulo}
              </h3>
              <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">{texto}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" asChild className="rounded-full bg-dourado text-[#2b2000] hover:bg-dourado/90">
            <Link to="/registar" onClick={() => registarEvento('Iniciar teste', { local: 'fecho' })}>
              {FECHO.accao}
              <ArrowRight size={16} className="ml-2" />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild className="rounded-full bg-transparent text-foreground">
            <a href={WHATSAPP_DEMO} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16} className="mr-2" />
              {FECHO.secundaria}
            </a>
          </Button>
        </div>
        <div className="mt-20 md:mt-28">
          <MarcaLarga />
        </div>
        <footer className="flex flex-col gap-3 border-t border-border py-6 text-sm text-muted-foreground md:flex-row md:justify-between">
          <p>© {ANO} Phakiti Moçambique. Não constitui aconselhamento jurídico.</p>
          <p className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/termos" className="hover:text-foreground hover:underline">
              Termos e Condições
            </Link>
            <Link to="/privacidade" className="hover:text-foreground hover:underline">
              Política de Privacidade
            </Link>
          </p>
        </footer>
      </div>
    </section>
  )
}

export default function LandingPage() {
  return (
    <div id="topo" className="min-h-dvh overflow-x-clip bg-background text-foreground">
      <a href="#conteudo" className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Saltar para o conteúdo
      </a>
      <Cabecalho />
      <main id="conteudo" tabIndex={-1} className="outline-none">
        <Percurso />
        <Funcionalidades />
        <Simulador />
        <SemLigacao />
        <Conformidade />
        <Fecho />
      </main>
    </div>
  )
}
