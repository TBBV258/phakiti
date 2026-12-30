import React from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { lerClaims } from '@/lib/jwt'
import { dbOffline, semLigacao } from '@/offline/db'
import { horasToleranciaOffline } from '@/offline/tolerancia'
import { licencaPermiteOperacoes } from '@/lib/licenca'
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
  offline: false,
  validadoEm: null,
  bloqueioOffline: null,
}

type Dados = Omit<EstadoAuth, 'carregando' | 'sessao'>
const { carregando: _c, sessao: _s, ...VAZIO_DADOS } = VAZIO
void _c
void _s

/** Guarda a validação online para poder trabalhar sem ligação (tolerância offline) */
async function guardarSessao(userId: string, d: Dados) {
  try {
    await dbOffline.sessao.put({
      id: 'actual',
      userId,
      validadoEm: Date.now(),
      perfil: d.perfil,
      instituicao: d.instituicao,
      licenca: d.licenca,
      permissoes: [...d.permissoes],
      dispositivo: d.dispositivo,
      estadoDispositivo: d.estadoDispositivo,
    })
  } catch (e) {
    console.warn('Sessão offline não guardada', e)
  }
}

/** Sem ligação: usa a última validação, se for deste utilizador e estiver dentro da tolerância */
async function sessaoOffline(userId: string): Promise<Dados> {
  const g = await dbOffline.sessao.get('actual').catch(() => undefined)
  if (!g || g.userId !== userId) {
    return { ...VAZIO_DADOS, offline: true, bloqueioOffline: 'Está sem ligação e este dispositivo ainda não tem dados guardados desta conta. Ligue-se à internet para entrar.' }
  }
  const horas = horasToleranciaOffline(g.instituicao)
  if (Date.now() - g.validadoEm > horas * 3_600_000) {
    return {
      ...VAZIO_DADOS,
      offline: true,
      validadoEm: g.validadoEm,
      bloqueioOffline: `Está sem ligação há mais de ${horas} horas. Ligue-se à internet para validar a conta e a licença.`,
    }
  }
  return {
    perfil: g.perfil,
    instituicao: g.instituicao,
    licenca: g.licenca,
    permissoes: new Set(g.permissoes),
    dispositivo: g.dispositivo,
    estadoDispositivo: g.estadoDispositivo,
    erro: null,
    offline: true,
    validadoEm: g.validadoEm,
    bloqueioOffline: null,
  }
}

async function carregarDados(sessao: Session): Promise<Dados> {
  if (!navigator.onLine) return sessaoOffline(sessao.user.id)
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
  if (erro && semLigacao(perfilRes.error ?? licencaRes.error)) return sessaoOffline(userId)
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

  const dados: Dados = {
    perfil,
    instituicao,
    licenca: (licencaRes.data as Licenca | null) ?? null,
    permissoes,
    dispositivo: disp,
    estadoDispositivo: disp?.estado ?? 'nao_registado',
    erro,
    offline: false,
    validadoEm: Date.now(),
    bloqueioOffline: null,
  }
  if (!erro && perfil) await guardarSessao(userId, dados)
  return dados
}

/**
 * Sessão actual. Sem ligação, um token expirado não pode ser renovado e o Supabase
 * devolve "sem sessão", embora a sessão continue guardada: nesse caso (só por falta
 * de rede) usa-se a sessão guardada para trabalhar offline. Os pedidos ao servidor
 * só voltam a funcionar quando o token for renovado com ligação.
 */
async function obterSessao(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession()
  if (data.session) return data.session
  if (!error || !semLigacao(error)) return null
  try {
    for (const chave of Object.keys(localStorage)) {
      if (!/^sb-.+-auth-token$/.test(chave)) continue
      const s = JSON.parse(localStorage.getItem(chave) ?? 'null') as Session | null
      if (s?.user?.id && s.refresh_token) return s
    }
  } catch {
    // armazenamento ilegível: segue sem sessão
  }
  return null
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
    // Revalidar a mesma conta (ligação que volta, configuração guardada) não mostra o ecrã de
    // carregamento: a página e o que se está a escrever ficam como estão.
    setEstado((e) =>
      e.sessao?.user.id === sessao.user.id && e.perfil && !e.carregando ? { ...e, sessao } : { ...e, carregando: true, sessao },
    )
    try {
      const dados = await carregarDados(sessao)
      if (pedido === pedidoActual.current) setEstado({ ...dados, sessao, carregando: false })
    } catch (e) {
      if (pedido !== pedidoActual.current) return
      if (semLigacao(e)) {
        const dados = await sessaoOffline(sessao.user.id)
        if (pedido === pedidoActual.current) setEstado({ ...dados, sessao, carregando: false })
        return
      }
      setEstado({ ...VAZIO, sessao, carregando: false, erro: e instanceof Error ? e.message : 'Erro ao carregar a conta.' })
    }
  }, [])

  React.useEffect(() => {
    void obterSessao().then(aplicarSessao)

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
    await aplicarSessao(await obterSessao())
  }, [aplicarSessao])

  const sair = React.useCallback(async () => {
    await supabase.auth.signOut()
    setEstado({ ...VAZIO, carregando: false })
  }, [])

  const valor = React.useMemo<ContextoAuth>(() => {
    // Com a licença expirada/suspensa ou a instituição suspensa, a app fica só de
    // leitura: as permissões de escrita deixam de contar (o servidor recusa na mesma).
    // A gestão de utilizadores/licença continua disponível para se poder renovar.
    const podeOperar = licencaPermiteOperacoes(estado.licenca) && (estado.instituicao?.estado ?? 'activa') === 'activa'
    const tem = (p: string) =>
      estado.permissoes.has(p) && (podeOperar || p.endsWith('.ler') || p.startsWith('relatorios.') || p.startsWith('utilizadores.'))
    return { ...estado, podeOperar, tem, recarregar, sair }
  }, [estado, recarregar, sair])

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
