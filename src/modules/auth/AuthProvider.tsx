import React from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { lerClaims } from '@/lib/jwt'
import type { Instituicao, Licenca, Perfil } from '@/lib/tipos'
import { AuthContext, type ContextoAuth, type EstadoAuth } from './contexto'

const VAZIO: EstadoAuth = {
  carregando: true,
  sessao: null,
  perfil: null,
  instituicao: null,
  licenca: null,
  permissoes: new Set(),
  dispositivo: null,
  estadoDispositivo: 'nao_registado',
  erro: null,
}

async function carregarDados(sessao: Session): Promise<Omit<EstadoAuth, 'carregando' | 'sessao'>> {
  const userId = sessao.user.id
  const sessionId = lerClaims(sessao.access_token).session_id

  const [perfilRes, licencaRes, sessaoDispRes] = await Promise.all([
    supabase.from('perfis').select('user_id, instituicao_id, nome, papel, activo').eq('user_id', userId).maybeSingle(),
    supabase.from('licencas').select('*').eq('user_id', userId).maybeSingle(),
    sessionId
      ? supabase
          .from('sessoes_dispositivo')
          .select('dispositivo_id, dispositivos(id, nome, tipo, estado)')
          .eq('session_id', sessionId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])

  const erro = perfilRes.error?.message ?? licencaRes.error?.message ?? null
  const perfil = (perfilRes.data as Perfil | null) ?? null

  let instituicao: Instituicao | null = null
  let permissoes = new Set<string>()
  if (perfil) {
    const [instRes, permRes] = await Promise.all([
      perfil.instituicao_id
        ? supabase.from('instituicoes').select('*').eq('id', perfil.instituicao_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('papeis_permissoes').select('permissao').eq('papel', perfil.papel),
    ])
    instituicao = (instRes.data as Instituicao | null) ?? null
    permissoes = new Set((permRes.data ?? []).map((p: { permissao: string }) => p.permissao))
  }

  const disp = (sessaoDispRes.data as { dispositivos: EstadoAuth['dispositivo'] } | null)?.dispositivos ?? null

  return {
    perfil,
    instituicao,
    licenca: (licencaRes.data as Licenca | null) ?? null,
    permissoes,
    dispositivo: disp,
    estadoDispositivo: disp?.estado ?? 'nao_registado',
    erro,
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = React.useState<EstadoAuth>(VAZIO)
  const pedidoActual = React.useRef(0)

  const aplicarSessao = React.useCallback(async (sessao: Session | null) => {
    const pedido = ++pedidoActual.current
    if (!sessao) {
      setEstado({ ...VAZIO, carregando: false })
      return
    }
    setEstado((e) => ({ ...e, carregando: true, sessao }))
    try {
      const dados = await carregarDados(sessao)
      if (pedido === pedidoActual.current) setEstado({ ...dados, sessao, carregando: false })
    } catch (e) {
      if (pedido === pedidoActual.current) {
        setEstado({ ...VAZIO, sessao, carregando: false, erro: e instanceof Error ? e.message : 'Erro ao carregar a conta.' })
      }
    }
  }, [])

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => aplicarSessao(data.session))

    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      // Evita chamadas ao Supabase dentro do callback (recomendação da biblioteca)
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') {
        setTimeout(() => aplicarSessao(sessao), 0)
      } else if (evento === 'TOKEN_REFRESHED') {
        setEstado((e) => ({ ...e, sessao }))
      }
    })
    return () => data.subscription.unsubscribe()
  }, [aplicarSessao])

  const recarregar = React.useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await aplicarSessao(data.session)
  }, [aplicarSessao])

  const sair = React.useCallback(async () => {
    await supabase.auth.signOut()
    setEstado({ ...VAZIO, carregando: false })
  }, [])

  const valor = React.useMemo<ContextoAuth>(
    () => ({ ...estado, tem: (p: string) => estado.permissoes.has(p), recarregar, sair }),
    [estado, recarregar, sair],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
