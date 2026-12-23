import type { Instituicao } from '@/lib/tipos'

// TODO(confirmar): tolerância offline da licença (o plano sugere 72 h).
export const TOLERANCIA_OFFLINE_PADRAO = 72
export const TOLERANCIA_OFFLINE_MIN = 1
export const TOLERANCIA_OFFLINE_MAX = 168

/** Horas que a app funciona sem validar a conta e a licença no servidor */
export function horasToleranciaOffline(inst: Pick<Instituicao, 'configuracoes'> | null | undefined): number {
  const v = Number(inst?.configuracoes?.tolerancia_offline_horas)
  if (!Number.isFinite(v)) return TOLERANCIA_OFFLINE_PADRAO
  return Math.min(TOLERANCIA_OFFLINE_MAX, Math.max(TOLERANCIA_OFFLINE_MIN, Math.round(v)))
}
