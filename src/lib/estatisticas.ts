// Estatísticas de visitas (Plausible): sem cookies e sem dados pessoais.
// Só nas páginas públicas. Dentro do portal (/app, /superadmin, …) há dados de clientes
// e não se envia nada a terceiros.
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { init, track } from '@plausible-analytics/tracker'

/** Domínio registado no Plausible (VITE_PLAUSIBLE_DOMINIO). Sem ele, nada é enviado. */
const DOMINIO = import.meta.env.VITE_PLAUSIBLE_DOMINIO

/** Rotas públicas que contam visitas (sem a base, ex.: '/phakiti'). */
export const ROTAS_PUBLICAS = new Set(['/', '/login', '/registar', '/recuperar', '/termos', '/privacidade'])

let iniciado = false

function activo(): boolean {
  if (!DOMINIO || !import.meta.env.PROD) return false
  if (!iniciado) {
    init({
      domain: DOMINIO,
      // as visitas são enviadas à mão, só nas rotas públicas
      autoCapturePageviews: false,
      logging: false,
      bindToWindow: false,
    })
    iniciado = true
  }
  return true
}

/** Endereço sem query string nem #: nunca envia tokens ou parâmetros. */
function urlLimpo(): string {
  return `${window.location.origin}${window.location.pathname}`
}

function rotaPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS.has(caminho.length > 1 ? caminho.replace(/\/$/, '') : caminho)
}

/** Conta uma visita sempre que se abre uma rota pública. Colocar dentro do BrowserRouter. */
export function EstatisticasPublicas() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (rotaPublica(pathname) && activo()) track('pageview', { url: urlLimpo() })
  }, [pathname])
  return null
}

/** Evento de conversão numa página pública (ex.: 'Iniciar teste', 'Registo concluído'). */
export function registarEvento(nome: string, props?: Record<string, string>) {
  if (!rotaPublica(window.location.pathname.slice(import.meta.env.BASE_URL.length - 1) || '/')) return
  if (activo()) track(nome, { props, url: urlLimpo() })
}
