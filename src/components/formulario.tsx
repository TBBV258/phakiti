// Campos de formulário reutilizáveis (select e textarea nativos com o estilo dos inputs)
import React from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const ESTILO =
  'flex w-full rounded-md border border-input bg-card px-3 py-2 text-sm ring-offset-background transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50'

interface Base {
  id: string
  label: string
  erro?: string
  ajuda?: string
  className?: string
}

function Envolvente({ id, label, erro, ajuda, className, children }: Base & { children: React.ReactNode }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-xs text-destructive">{erro}</p>
      ) : ajuda ? (
        <p className="text-xs text-muted-foreground">{ajuda}</p>
      ) : null}
    </div>
  )
}

export function CampoSelect({
  id,
  label,
  erro,
  ajuda,
  className,
  opcoes,
  vazio,
  ...props
}: Base &
  Omit<React.ComponentProps<'select'>, 'id' | 'className'> & {
    opcoes: Record<string, string> | [string, string][]
    /** Texto da opção vazia (omitir para não ter opção vazia) */
    vazio?: string
  }) {
  const lista = Array.isArray(opcoes) ? opcoes : Object.entries(opcoes)
  return (
    <Envolvente id={id} label={label} erro={erro} ajuda={ajuda} className={className}>
      <select id={id} aria-invalid={!!erro} aria-describedby={erro ? `${id}-erro` : undefined} className={cn(ESTILO, 'h-10', erro && 'border-destructive')} {...props}>
        {vazio !== undefined && <option value="">{vazio}</option>}
        {lista.map(([valor, texto]) => (
          <option key={valor} value={valor}>
            {texto}
          </option>
        ))}
      </select>
    </Envolvente>
  )
}

export function CampoTextoLongo({
  id,
  label,
  erro,
  ajuda,
  className,
  ...props
}: Base & Omit<React.ComponentProps<'textarea'>, 'id' | 'className'>) {
  return (
    <Envolvente id={id} label={label} erro={erro} ajuda={ajuda} className={className}>
      <textarea id={id} rows={3} aria-invalid={!!erro} aria-describedby={erro ? `${id}-erro` : undefined} className={cn(ESTILO, erro && 'border-destructive')} {...props} />
    </Envolvente>
  )
}

/** Cabeçalho de página com título, descrição e acções */
export function CabecalhoPagina({
  titulo,
  descricao,
  children,
}: {
  titulo: React.ReactNode
  descricao?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="text-sm text-muted-foreground mt-1">{descricao}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function Etiqueta({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', className)}>{children}</span>
}
