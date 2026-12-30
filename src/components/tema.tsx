// Tema claro/escuro. A escolha fica guardada no dispositivo; "sistema" segue o telemóvel/PC.
// O index.html aplica a classe antes de a app arrancar, para não haver "flash" de tema errado.
import React from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Tema = 'claro' | 'escuro' | 'sistema'

const CHAVE = 'phakiti-tema'
const COR_BARRA = { claro: '#006066', escuro: '#0d1314' }
const consulta = () => window.matchMedia('(prefers-color-scheme: dark)')

function lerTema(): Tema {
  const v = localStorage.getItem(CHAVE)
  return v === 'claro' || v === 'escuro' ? v : 'sistema'
}

function aplicar(tema: Tema) {
  const escuro = tema === 'escuro' || (tema === 'sistema' && consulta().matches)
  document.documentElement.classList.toggle('dark', escuro)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? COR_BARRA.escuro : COR_BARRA.claro)
}

const ouvintes = new Set<() => void>()
let temaActual: Tema = typeof window === 'undefined' ? 'sistema' : lerTema()

function definirTema(t: Tema) {
  temaActual = t
  if (t === 'sistema') localStorage.removeItem(CHAVE)
  else localStorage.setItem(CHAVE, t)
  aplicar(t)
  ouvintes.forEach((f) => f())
}

if (typeof window !== 'undefined') {
  aplicar(temaActual)
  consulta().addEventListener('change', () => temaActual === 'sistema' && aplicar('sistema'))
  // Mudança feita noutro separador
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE) {
      temaActual = lerTema()
      aplicar(temaActual)
      ouvintes.forEach((f) => f())
    }
  })
}

export function useTema() {
  const tema = React.useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => temaActual,
  )
  return { tema, definirTema }
}

const SEGUINTE: Record<Tema, Tema> = { claro: 'escuro', escuro: 'sistema', sistema: 'claro' }
const ROTULO: Record<Tema, string> = { claro: 'Tema claro', escuro: 'Tema escuro', sistema: 'Tema do sistema' }
const ICONE = { claro: Sun, escuro: Moon, sistema: Monitor }

/** Botão que alterna claro → escuro → sistema */
export function AlternarTema({ className }: { className?: string }) {
  const { tema } = useTema()
  const Icone = ICONE[tema]
  return (
    <button
      type="button"
      onClick={() => definirTema(SEGUINTE[tema])}
      title={`${ROTULO[tema]} (clique para mudar)`}
      aria-label={`${ROTULO[tema]}. Mudar tema`}
      className={cn(
        'inline-flex h-11 w-11 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9 md:w-9',
        className,
      )}
    >
      <Icone size={17} />
    </button>
  )
}
