import React from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import type { Papel } from '@/lib/tipos'
import { useAuth } from './contexto'
import { Alerta, AuthLayout, EcraCarregamento } from './componentes'

interface Props {
  children: React.ReactNode
  /** Exige dispositivo activo ligado à sessão (por omissão sim) */
  exigeDispositivo?: boolean
  /** Papéis permitidos (por omissão: todos os de instituição, sem super_admin) */
  papeis?: Papel[]
  /** Permissão necessária (tabela papeis_permissoes) */
  permissao?: string
}

/**
 * Ordem das verificações: sessão → perfil/instituição → conta activa →
 * dispositivo registado → papel/permissão.
 */
export function RotaProtegida({ children, exigeDispositivo = true, papeis, permissao }: Props) {
  const auth = useAuth()
  const location = useLocation()

  if (auth.carregando) return <EcraCarregamento />
  if (!auth.sessao) return <Navigate to="/login" replace state={{ de: location.pathname }} />
  if (auth.bloqueioOffline) {
    return (
      <AuthLayout titulo="Sem ligação">
        <div className="space-y-4">
          <Alerta tipo="info">{auth.bloqueioOffline}</Alerta>
          <Button className="w-full" onClick={() => void auth.recarregar()}>
            Tentar de novo
          </Button>
        </div>
      </AuthLayout>
    )
  }
  if (!auth.perfil) return <Navigate to="/boas-vindas" replace />

  if (!auth.perfil.activo || auth.instituicao?.estado === 'suspensa' || auth.instituicao?.estado === 'encerrada') {
    return (
      <AuthLayout titulo="Acesso bloqueado">
        <div className="space-y-4">
          <Alerta>
            {!auth.perfil.activo
              ? 'A sua conta foi desactivada. Contacte o administrador da instituição.'
              : 'A instituição está suspensa. Contacte o suporte Phakiti.'}
          </Alerta>
          <Button variant="outline" className="w-full" onClick={() => void auth.sair()}>
            Sair
          </Button>
        </div>
      </AuthLayout>
    )
  }

  if (exigeDispositivo && auth.estadoDispositivo !== 'activo') {
    return <Navigate to="/dispositivo" replace state={{ de: location.pathname }} />
  }

  const papeisPermitidos = papeis ?? (['admin', 'gestor', 'oficial', 'caixa', 'contabilista', 'auditor', 'reclamacoes'] as Papel[])
  if (papeis?.length === 1 && papeis[0] === 'super_admin' && auth.perfil.papel !== 'super_admin') {
    return (
      <AuthLayout titulo="Área reservada ao Super Admin">
        <div className="space-y-4">
          <Alerta tipo="info">
            Esta página serve para gerir todas as instituições do Phakiti e só abre com uma conta de Super Admin.
            A conta com que entrou é de uma instituição.
          </Alerta>
          <Button className="w-full" asChild>
            <Link to="/app">Ir para a minha instituição</Link>
          </Button>
          <Button variant="outline" className="w-full" onClick={() => void auth.sair()}>
            Sair e entrar com outra conta
          </Button>
        </div>
      </AuthLayout>
    )
  }
  if (!papeisPermitidos.includes(auth.perfil.papel)) {
    return <Navigate to={auth.perfil.papel === 'super_admin' ? '/superadmin' : '/app'} replace />
  }
  if (permissao && !auth.tem(permissao)) return <Navigate to="/app" replace />

  return <>{children}</>
}
