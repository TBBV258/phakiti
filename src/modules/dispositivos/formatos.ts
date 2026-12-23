import { format } from 'date-fns'
import { pt } from 'date-fns/locale'

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return '—'
  return format(new Date(iso), "d MMM yyyy 'às' HH:mm", { locale: pt })
}

export const NOMES_ESTADO_DISPOSITIVO = {
  activo: 'Activo',
  pendente: 'Pendente',
  revogado: 'Revogado',
} as const

export const CORES_ESTADO_DISPOSITIVO = {
  activo: 'bg-success/15 text-success-foreground',
  pendente: 'bg-warning/15 text-warning-foreground',
  revogado: 'bg-muted text-muted-foreground',
} as const
