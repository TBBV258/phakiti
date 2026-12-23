/**
 * Identidade do dispositivo (plano, secção 5.3).
 *
 * Gera um par de chaves ECDSA P-256 com a chave privada NÃO exportável,
 * guardado em IndexedDB. A chave pública identifica o dispositivo; a privada
 * assina "<session_id>.<timestamp>" para provar a posse no registo.
 * Limitação assumida: limpar os dados do browser apaga a identidade e o
 * administrador tem de libertar a vaga.
 */
import Dexie, { type Table } from 'dexie'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { lerClaims } from '@/lib/jwt'
import type { TipoDispositivo } from '@/lib/tipos'

interface RegistoChave {
  id: 'principal'
  privada: CryptoKey
  publicaSpki: string // base64
  nome?: string
  tipo?: TipoDispositivo
}

class DispositivoDB extends Dexie {
  chaves!: Table<RegistoChave, string>
  constructor() {
    super('phakiti_dispositivo')
    this.version(1).stores({ chaves: 'id' })
  }
}

const db = new DispositivoDB()

function paraBase64(buf: ArrayBuffer): string {
  let s = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

export async function obterChaveLocal(): Promise<RegistoChave | undefined> {
  return db.chaves.get('principal')
}

async function obterOuCriarChave(): Promise<RegistoChave> {
  const existente = await obterChaveLocal()
  if (existente) return existente

  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const spki = await crypto.subtle.exportKey('spki', par.publicKey)
  const registo: RegistoChave = { id: 'principal', privada: par.privateKey, publicaSpki: paraBase64(spki) }
  await db.chaves.put(registo)
  return registo
}

/** Tipo provável pelo user agent e ecrã (declarado pelo utilizador, validado no servidor) */
export function detectarTipo(): TipoDispositivo {
  const ua = navigator.userAgent
  const ipadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPad|Tablet/i.test(ua) || ipadOS || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet'
  if (/iPhone|Android.+Mobile|Windows Phone/i.test(ua)) return 'telemovel'
  return 'pc'
}

export function nomeSugerido(tipo: TipoDispositivo): string {
  const ua = navigator.userAgent
  const so = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : ''
  const base = { pc: 'PC', telemovel: 'Telemóvel', tablet: 'Tablet' }[tipo]
  return so ? `${base} ${so}` : base
}

export type ResultadoRegisto =
  | { estado: 'activo' | 'pendente'; dispositivo_id: string }
  | { estado: 'sem_vaga' | 'revogado' | 'erro'; erro: string }

export async function registarDispositivo(tipo: TipoDispositivo, nome: string): Promise<ResultadoRegisto> {
  const { data: sessao } = await supabase.auth.getSession()
  const sessionId = lerClaims(sessao.session?.access_token).session_id
  if (!sessionId) return { estado: 'erro', erro: 'Sessão inválida. Entre novamente.' }

  const chave = await obterOuCriarChave()
  const timestamp = Date.now()
  const assinatura = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    chave.privada,
    new TextEncoder().encode(`${sessionId}.${timestamp}`),
  )

  const { data, error } = await supabase.functions.invoke<ResultadoRegisto>('registar_dispositivo', {
    body: { chave_publica: chave.publicaSpki, tipo, nome, timestamp, assinatura: paraBase64(assinatura) },
  })

  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const corpo = (await error.context.json()) as { estado?: string; erro?: string }
        const estado = corpo.estado === 'sem_vaga' || corpo.estado === 'revogado' ? corpo.estado : 'erro'
        return { estado, erro: corpo.erro ?? 'Não foi possível registar o dispositivo.' }
      } catch {
        /* resposta sem JSON */
      }
    }
    return { estado: 'erro', erro: 'Não foi possível contactar o servidor. Verifique a ligação.' }
  }
  if (!data) return { estado: 'erro', erro: 'Resposta vazia do servidor.' }

  await db.chaves.update('principal', { nome, tipo })
  return data
}
