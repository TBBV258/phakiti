import React from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('flex items-center gap-2', className)}>
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center">
        <span className="text-white font-bold text-sm">P</span>
      </div>
      <span className="text-xl font-semibold">Phakiti</span>
    </Link>
  )
}

export function AuthLayout({
  titulo,
  descricao,
  children,
  largura = 'max-w-md',
}: {
  titulo: string
  descricao?: React.ReactNode
  children: React.ReactNode
  largura?: string
}) {
  return (
    <div className="min-h-screen bg-muted/40 flex flex-col items-center justify-center px-4 py-10">
      <Logo className="mb-8" />
      <Card className={cn('w-full', largura)}>
        <CardHeader>
          <CardTitle className="text-xl">{titulo}</CardTitle>
          {descricao && <CardDescription>{descricao}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
      <p className="mt-6 text-xs text-muted-foreground">Phakiti © {new Date().getFullYear()} · Microcrédito em Moçambique</p>
    </div>
  )
}

export function Campo({
  id,
  label,
  erro,
  ajuda,
  className,
  ...props
}: React.ComponentProps<typeof Input> & { id: string; label: string; erro?: string; ajuda?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={!!erro} className={cn(erro && 'border-destructive')} {...props} />
      {erro ? (
        <p className="text-xs text-destructive">{erro}</p>
      ) : ajuda ? (
        <p className="text-xs text-muted-foreground">{ajuda}</p>
      ) : null}
    </div>
  )
}

export function Alerta({ tipo = 'erro', children }: { tipo?: 'erro' | 'sucesso' | 'info'; children: React.ReactNode }) {
  const Icone = tipo === 'sucesso' ? CheckCircle2 : AlertCircle
  return (
    <div
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={cn(
        'flex gap-2 rounded-md border p-3 text-sm',
        tipo === 'erro' && 'border-destructive/30 bg-destructive/10 text-destructive',
        tipo === 'sucesso' && 'border-success/30 bg-success/10 text-success-foreground',
        tipo === 'info' && 'border-info/30 bg-info/10 text-info-foreground',
      )}
    >
      <Icone size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export function EcraCarregamento({ texto = 'A carregar…' }: { texto?: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center gap-2 text-muted-foreground text-sm">
      <Loader2 size={18} className="animate-spin" />
      {texto}
    </div>
  )
}
