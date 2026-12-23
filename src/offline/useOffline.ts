import { useEffect, useState, useSyncExternalStore } from 'react'
import type { OperacaoPendente } from './db'
import { aoMudarFila, aSincronizar, operacoesDe } from './fila'

function subscreverLigacao(f: () => void) {
  window.addEventListener('online', f)
  window.addEventListener('offline', f)
  return () => {
    window.removeEventListener('online', f)
    window.removeEventListener('offline', f)
  }
}

/** true quando o browser tem ligação à rede */
export function useLigado(): boolean {
  return useSyncExternalStore(subscreverLigacao, () => navigator.onLine, () => true)
}

/** Operações por enviar deste utilizador e se a sincronização está a correr */
export function useFilaOffline(utilizador: string | undefined) {
  const [ops, setOps] = useState<OperacaoPendente[]>([])
  const [emCurso, setEmCurso] = useState(false)
  useEffect(() => {
    if (!utilizador) return
    let vivo = true
    const ler = () => {
      setEmCurso(aSincronizar())
      void operacoesDe(utilizador).then((o) => vivo && setOps(o))
    }
    ler()
    const parar = aoMudarFila(ler)
    return () => {
      vivo = false
      parar()
    }
  }, [utilizador])
  return { ops: utilizador ? ops : [], emCurso }
}
