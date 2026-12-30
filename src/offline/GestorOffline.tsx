// Sem interface: repõe a cópia local das consultas, guarda-a quando muda,
// e sincroniza a outbox quando a ligação volta.
import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/modules/auth/contexto'
import { limparDadosLocais } from './db'
import { sincronizar } from './fila'
import { guardarConsultas, reporConsultas } from './persistencia'

const INTERVALO_SYNC_MS = 60_000

export function GestorOffline() {
  const qc = useQueryClient()
  const { sessao, perfil, recarregar } = useAuth()
  const utilizador = sessao?.user.id
  const anterior = useRef<string | undefined>(undefined)

  // sair da conta: apagar a cópia local e a memória das consultas
  useEffect(() => {
    if (anterior.current && !utilizador) {
      qc.clear()
      void limparDadosLocais()
    }
    anterior.current = utilizador
  }, [utilizador, qc])

  // repor e depois guardar (com intervalo) a cópia das consultas
  useEffect(() => {
    if (!utilizador || !perfil) return
    let parado = false
    let temporizador: ReturnType<typeof setTimeout> | null = null
    let desligar: (() => void) | null = null
    void reporConsultas(qc, utilizador).finally(() => {
      if (parado) return
      desligar = qc.getQueryCache().subscribe(() => {
        if (temporizador) return
        temporizador = setTimeout(() => {
          temporizador = null
          void guardarConsultas(qc, utilizador).catch((e) => console.warn('Cópia local não guardada', e))
        }, 3000)
      })
    })
    return () => {
      parado = true
      desligar?.()
      if (temporizador) clearTimeout(temporizador)
    }
  }, [utilizador, perfil, qc])

  // sincronizar ao arrancar, quando a ligação volta e periodicamente
  useEffect(() => {
    if (!utilizador || !perfil) return
    const enviar = async () => {
      if (!navigator.onLine) return
      const r = await sincronizar(utilizador)
      if (r.enviadas > 0) {
        void qc.invalidateQueries({ queryKey: ['clientes'] })
        void qc.invalidateQueries({ queryKey: ['pagamentos'] })
        void qc.invalidateQueries({ queryKey: ['emprestimos'] })
      }
    }
    const aoLigar = () => {
      // valida de novo no servidor a conta, a licença e o dispositivo (pode ter sido
      // revogado ou a licença ter expirado enquanto estava sem ligação) e envia o pendente
      void recarregar()
      void enviar()
    }
    void enviar()
    window.addEventListener('online', aoLigar)
    const id = setInterval(() => void enviar(), INTERVALO_SYNC_MS)
    return () => {
      window.removeEventListener('online', aoLigar)
      clearInterval(id)
    }
  }, [utilizador, perfil, recarregar, qc])

  return null
}
