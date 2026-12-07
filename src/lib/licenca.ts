import type { Licenca } from '@/lib/tipos'

const FUSO = 'Africa/Maputo'
export const DIAS_AVISO = [30, 15, 5, 3, 1] as const

/** Data (AAAA-MM-DD) no fuso de Maputo, em milissegundos UTC à meia-noite */
function diaMaputo(d: Date): number {
  const [a, m, dia] = d.toLocaleDateString('en-CA', { timeZone: FUSO }).split('-').map(Number)
  return Date.UTC(a, m - 1, dia)
}

/** Dias restantes até à data, contados em dias de calendário de Maputo (igual à função SQL) */
export function diasRestantes(fim: string | Date, agora: Date = new Date()): number {
  return Math.round((diaMaputo(new Date(fim)) - diaMaputo(agora)) / 86_400_000)
}

export type SituacaoLicenca =
  | { tipo: 'trial'; dias: number; urgencia: 'normal' | 'aviso' | 'critico' }
  | { tipo: 'activa'; dias: number | null }
  | { tipo: 'expirada' }
  | { tipo: 'suspensa' }
  | { tipo: 'sem_licenca' }

export function situacaoLicenca(l: Licenca | null, agora: Date = new Date()): SituacaoLicenca {
  if (!l) return { tipo: 'sem_licenca' }
  if (l.estado === 'suspensa') return { tipo: 'suspensa' }
  if (l.estado === 'activa') {
    if (l.fim && new Date(l.fim) <= agora) return { tipo: 'expirada' }
    return { tipo: 'activa', dias: l.fim ? diasRestantes(l.fim, agora) : null }
  }
  if (l.estado === 'trial' && new Date(l.trial_fim) > agora) {
    const dias = diasRestantes(l.trial_fim, agora)
    return { tipo: 'trial', dias, urgencia: dias <= 5 ? 'critico' : dias <= 30 ? 'aviso' : 'normal' }
  }
  return { tipo: 'expirada' }
}

/** Licença permite novas operações (espelha private.licenca_activa) */
export function licencaPermiteOperacoes(l: Licenca | null): boolean {
  const s = situacaoLicenca(l)
  return s.tipo === 'trial' || s.tipo === 'activa'
}
