// Edge Function: registar_dispositivo
//
// Regista/valida o dispositivo do utilizador e liga-o à sessão actual
// (tabela sessoes_dispositivo). Limite por utilizador: 1 PC, 2 telemóveis,
// 1 tablet (valores em licencas.limite_*).
//
// O cliente gera um par de chaves ECDSA P-256 não exportável (WebCrypto) e envia
// a chave pública + assinatura de "<session_id>.<timestamp>", provando que
// possui a chave privada. O hash SHA-256 da chave pública identifica o dispositivo.

import { createClient } from 'npm:@supabase/supabase-js@2'

type Tipo = 'pc' | 'telemovel' | 'tablet'

const TIPOS: Tipo[] = ['pc', 'telemovel', 'tablet']
const JANELA_ASSINATURA_MS = 5 * 60 * 1000

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function resposta(status: number, corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function base64ParaBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function sha256Hex(dados: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', dados)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

// Heurística simples: recusa declarações claramente incoerentes com o user agent.
// É contornável (limitação assumida no plano, secção 5.3).
function tipoCoerente(tipo: Tipo, ua: string): boolean {
  const telemovel = /iPhone|Android.+Mobile|Windows Phone|Mobile Safari/i.test(ua) && !/iPad|Tablet/i.test(ua)
  if (tipo === 'pc') return !telemovel
  if (tipo === 'telemovel') return !/Windows NT|Macintosh|X11|CrOS/i.test(ua) || telemovel
  return true
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido.' })

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return resposta(401, { erro: 'Sessão em falta.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Valida o JWT e obtém user_id e session_id
  const { data: claimsData, error: claimsErro } = await admin.auth.getClaims(token)
  const claims = claimsData?.claims as { sub?: string; session_id?: string } | undefined
  if (claimsErro || !claims?.sub || !claims.session_id) {
    return resposta(401, { erro: 'Sessão inválida. Entre novamente.' })
  }
  const userId = claims.sub
  const sessionId = claims.session_id

  let corpo: { chave_publica?: string; tipo?: string; nome?: string; timestamp?: number; assinatura?: string }
  try {
    corpo = await req.json()
  } catch {
    return resposta(400, { erro: 'Pedido inválido.' })
  }

  const tipo = corpo.tipo as Tipo
  const nome = (corpo.nome ?? '').trim().slice(0, 80)
  if (!TIPOS.includes(tipo)) return resposta(400, { erro: 'Tipo de dispositivo inválido.' })
  if (!nome) return resposta(400, { erro: 'Indique um nome para o dispositivo.' })
  if (!corpo.chave_publica || !corpo.assinatura || typeof corpo.timestamp !== 'number') {
    return resposta(400, { erro: 'Identidade do dispositivo em falta.' })
  }
  if (Math.abs(Date.now() - corpo.timestamp) > JANELA_ASSINATURA_MS) {
    return resposta(400, { erro: 'Assinatura expirada. Verifique a data/hora do dispositivo.' })
  }

  const ua = req.headers.get('User-Agent') ?? ''
  if (!tipoCoerente(tipo, ua)) {
    return resposta(400, { erro: 'O tipo declarado não corresponde a este dispositivo.' })
  }

  // Prova de posse da chave privada
  let chaveSpki: Uint8Array
  try {
    chaveSpki = base64ParaBytes(corpo.chave_publica)
    const chave = await crypto.subtle.importKey('spki', chaveSpki, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
      'verify',
    ])
    const valida = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      chave,
      base64ParaBytes(corpo.assinatura),
      new TextEncoder().encode(`${sessionId}.${corpo.timestamp}`),
    )
    if (!valida) return resposta(400, { erro: 'Assinatura do dispositivo inválida.' })
  } catch {
    return resposta(400, { erro: 'Chave do dispositivo inválida.' })
  }
  const deviceKeyHash = await sha256Hex(chaveSpki)

  // Perfil e instituição
  const { data: perfil } = await admin
    .from('perfis')
    .select('user_id, instituicao_id, papel, activo, instituicoes(estado, configuracoes)')
    .eq('user_id', userId)
    .maybeSingle()

  if (!perfil || !perfil.activo) return resposta(403, { erro: 'Utilizador sem perfil activo.' })
  const instituicao = perfil.instituicoes as unknown as { estado: string; configuracoes: Record<string, unknown> } | null
  if (instituicao && instituicao.estado !== 'activa') {
    return resposta(403, { erro: 'A instituição está suspensa. Contacte o suporte.' })
  }

  const ligarSessao = async (dispositivoId: string) => {
    await admin
      .from('sessoes_dispositivo')
      .upsert({ session_id: sessionId, dispositivo_id: dispositivoId, user_id: userId }, { onConflict: 'session_id' })
    await admin.from('dispositivos').update({ ultimo_acesso: new Date().toISOString() }).eq('id', dispositivoId)
  }

  // Dispositivo já conhecido?
  const { data: existente } = await admin
    .from('dispositivos')
    .select('id, estado, tipo, nome')
    .eq('user_id', userId)
    .eq('device_key_hash', deviceKeyHash)
    .maybeSingle()

  if (existente) {
    if (existente.estado === 'activo') {
      await ligarSessao(existente.id)
      return resposta(200, { estado: 'activo', dispositivo_id: existente.id })
    }
    if (existente.estado === 'pendente') {
      return resposta(200, { estado: 'pendente', dispositivo_id: existente.id })
    }
    return resposta(403, {
      estado: 'revogado',
      erro: 'Este dispositivo foi revogado. Peça ao administrador para o reactivar.',
    })
  }

  // Vagas por tipo
  const { data: licenca } = await admin
    .from('licencas')
    .select('limite_pc, limite_telemovel, limite_tablet')
    .eq('user_id', userId)
    .maybeSingle()

  const limite =
    tipo === 'pc'
      ? (licenca?.limite_pc ?? 1)
      : tipo === 'telemovel'
        ? (licenca?.limite_telemovel ?? 2)
        : (licenca?.limite_tablet ?? 1)

  const { count } = await admin
    .from('dispositivos')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('tipo', tipo)
    .neq('estado', 'revogado')

  const nomesTipo: Record<Tipo, string> = { pc: 'PC', telemovel: 'telemóveis', tablet: 'tablet' }
  if ((count ?? 0) >= limite) {
    return resposta(409, {
      estado: 'sem_vaga',
      erro: `Já tem o máximo de ${limite} ${nomesTipo[tipo]} registado(s). Revogue um dispositivo ou peça ao administrador para libertar a vaga.`,
    })
  }

  // Admin e super_admin ficam activos; os restantes conforme a configuração da instituição
  const exigeAprovacao =
    perfil.papel !== 'admin' && perfil.papel !== 'super_admin' && instituicao?.configuracoes?.aprovacao_dispositivos === true

  const { data: novo, error: erroInsert } = await admin
    .from('dispositivos')
    .insert({
      user_id: userId,
      instituicao_id: perfil.instituicao_id,
      tipo,
      nome,
      device_key_hash: deviceKeyHash,
      estado: exigeAprovacao ? 'pendente' : 'activo',
    })
    .select('id, estado')
    .single()

  if (erroInsert || !novo) {
    // P0001: limite atingido (trigger) em pedidos concorrentes
    if (erroInsert?.code === 'P0001') return resposta(409, { estado: 'sem_vaga', erro: erroInsert.message })
    return resposta(500, { erro: 'Não foi possível registar o dispositivo.' })
  }

  if (novo.estado === 'activo') await ligarSessao(novo.id)
  return resposta(200, { estado: novo.estado, dispositivo_id: novo.id })
})
