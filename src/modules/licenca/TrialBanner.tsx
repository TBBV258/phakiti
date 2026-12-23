import { AlertTriangle, Clock, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { situacaoLicenca } from '@/lib/licenca'
import { useAuth } from '@/modules/auth/contexto'

function plural(n: number) {
  return n === 1 ? '1 dia' : `${n} dias`
}

/** Banner persistente do trial/licença (plano, secção 5.2) */
export function TrialBanner({ compacto = false, apenasUrgente = false }: { compacto?: boolean; apenasUrgente?: boolean }) {
  const { licenca, tem } = useAuth()
  const s = situacaoLicenca(licenca)

  if (s.tipo === 'activa' || s.tipo === 'sem_licenca') return null
  // A partir dos 30 dias restantes (primeiro aviso) o banner do topo fica visível
  if (apenasUrgente && s.tipo === 'trial' && s.urgencia === 'normal') return null

  let titulo: string
  let texto: string
  let estilo: string
  let Icone = Clock

  if (s.tipo === 'trial') {
    titulo = s.dias === 0 ? 'O teste termina hoje' : `Teste gratuito: faltam ${plural(s.dias)}`
    texto = 'Active a licença para continuar a registar operações depois do teste.'
    estilo =
      s.urgencia === 'critico'
        ? 'border-destructive/40 bg-destructive/10 text-destructive'
        : s.urgencia === 'aviso'
          ? 'border-warning/40 bg-warning/10 text-warning-foreground'
          : 'border-transparent bg-primary-soft text-primary-soft-foreground'
    if (s.urgencia !== 'normal') Icone = AlertTriangle
  } else if (s.tipo === 'suspensa') {
    titulo = 'Licença suspensa'
    texto = 'Novas operações estão bloqueadas. Contacte o suporte Phakiti.'
    estilo = 'border-destructive/40 bg-destructive/10 text-destructive'
    Icone = XCircle
  } else {
    titulo = 'O período de teste terminou'
    // TODO(confirmar): período de leitura/exportação após o fim do trial
    texto = 'Pode consultar e exportar dados, mas novas operações estão bloqueadas até activar a licença.'
    estilo = 'border-destructive/40 bg-destructive/10 text-destructive'
    Icone = XCircle
  }

  if (compacto) {
    return (
      <div className={cn('rounded-md border px-3 py-2', estilo)} role="status">
        <p className="text-xs font-medium flex items-center gap-1.5">
          <Icone size={13} />
          {titulo}
        </p>
      </div>
    )
  }

  return (
    <div className={cn('flex items-start gap-3 border-b px-4 md:px-6 py-2.5 text-sm', estilo)} role="status">
      <Icone size={16} className="mt-0.5 shrink-0" />
      <p>
        <span className="font-medium">{titulo}.</span> <span className="opacity-90">{texto}</span>{' '}
        {tem('utilizadores.editar') && s.tipo !== 'suspensa' ? (
          <Link to="/app/licenca" className="font-semibold underline underline-offset-2">Pagar a licença</Link>
        ) : (
          <Link to="/app/suporte" className="font-semibold underline underline-offset-2">Falar com o suporte</Link>
        )}
      </p>
    </div>
  )
}
