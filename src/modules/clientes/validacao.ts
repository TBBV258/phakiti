// Validação Zod dos dados do cliente (as mesmas regras existem como CHECK na base)
import { z } from 'zod'
import { Decimal, parseMZN } from '@/lib/money'

/** BI moçambicano: 12 dígitos + 1 letra. TODO(confirmar) formatos antigos/estrangeiros */
export const RE_BI = /^\d{12}[A-Z]$/
export const RE_NUIT = /^\d{9}$/
/** Telemóvel moçambicano: 82–87 + 7 dígitos */
const RE_TELEMOVEL = /^8[2-7]\d{7}$/

/** "84 123 4567", "+258841234567", "258 84..." → "+258841234567" (ou null se inválido) */
export function normalizarTelefone(valor: string): string | null {
  let d = valor.replace(/[\s\-().]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('258') && d.length === 12) d = d.slice(3)
  return RE_TELEMOVEL.test(d) ? `+258${d}` : null
}

/** "+258841234567" → "+258 84 123 4567" */
export function formatarTelefone(valor: string | null | undefined): string {
  if (!valor) return '—'
  const m = /^\+258 ?(\d{2})(\d{3})(\d{4})$/.exec(valor)
  return m ? `+258 ${m[1]} ${m[2]} ${m[3]}` : valor
}

export const normalizarBI = (v: string) => v.replace(/\s/g, '').toUpperCase()
export const normalizarNUIT = (v: string) => v.replace(/\s/g, '')

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .transform((v) => (v === '' ? null : v))

const dataOpcional = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida.')
  .transform((v) => (v === '' ? null : v))

const telefoneObrigatorio = z
  .string()
  .trim()
  .min(1, 'Indique o telefone.')
  .transform((v, ctx) => {
    const n = normalizarTelefone(v)
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Telefone inválido (ex.: 84 123 4567).' })
      return z.NEVER
    }
    return n
  })

const telefoneOpcional = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === '') return null
    const n = normalizarTelefone(v)
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Telefone inválido (ex.: 84 123 4567).' })
      return z.NEVER
    }
    return n
  })

/** Valor monetário opcional → string com 2 casas (nunca number) */
const dinheiroOpcional = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === '') return null
    try {
      const d = parseMZN(v)
      if (d.isNaN() || d.isNegative()) throw new Error()
      return d.toDecimalPlaces(2).toFixed(2)
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Valor inválido (ex.: 15 000,00).' })
      return z.NEVER
    }
  })

export const esquemaCliente = z
  .object({
    nome: z.string().trim().min(3, 'Indique o nome completo.').max(200, 'Máximo 200 caracteres.'),
    genero: z.enum(['', 'feminino', 'masculino']).transform((v) => (v === '' ? null : v)),
    data_nascimento: dataOpcional,
    estado_civil: z
      .enum(['', 'solteiro', 'casado', 'uniao_facto', 'divorciado', 'viuvo'])
      .transform((v) => (v === '' ? null : v)),
    bi_numero: z
      .string()
      .transform(normalizarBI)
      .refine((v) => RE_BI.test(v), 'BI inválido: 12 dígitos seguidos de uma letra (ex.: 110100123456A).'),
    bi_validade: dataOpcional,
    nuit: z
      .string()
      .transform(normalizarNUIT)
      .refine((v) => v === '' || RE_NUIT.test(v), 'NUIT inválido (9 dígitos).')
      .transform((v) => (v === '' ? null : v)),
    telefone: telefoneObrigatorio,
    telefone_alternativo: telefoneOpcional,
    email: z
      .string()
      .trim()
      .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Email inválido.')
      .transform((v) => (v === '' ? null : v.toLowerCase())),
    provincia: textoOpcional(60),
    distrito: textoOpcional(80),
    bairro: textoOpcional(120),
    morada: textoOpcional(300),
    actividade: textoOpcional(120),
    local_trabalho: textoOpcional(200),
    rendimento_declarado: dinheiroOpcional,
    risco_cliente: z.enum(['baixo', 'medio', 'alto']),
    estado: z.enum(['activo', 'inactivo', 'bloqueado']),
    observacoes: textoOpcional(2000),
  })
  .superRefine((v, ctx) => {
    if (v.data_nascimento) {
      const nasc = new Date(v.data_nascimento)
      const hoje = new Date()
      let idade = hoje.getFullYear() - nasc.getFullYear()
      const m = hoje.getMonth() - nasc.getMonth()
      if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) idade--
      // TODO(confirmar): idade mínima legal para contratar crédito (assumido 18 anos)
      if (idade < 18) ctx.addIssue({ code: 'custom', path: ['data_nascimento'], message: 'O cliente tem de ter pelo menos 18 anos.' })
      if (idade > 110) ctx.addIssue({ code: 'custom', path: ['data_nascimento'], message: 'Data de nascimento inválida.' })
    }
  })

export type FormCliente = z.input<typeof esquemaCliente>
export type DadosCliente = z.output<typeof esquemaCliente>

export const formVazio: FormCliente = {
  nome: '',
  genero: '',
  data_nascimento: '',
  estado_civil: '',
  bi_numero: '',
  bi_validade: '',
  nuit: '',
  telefone: '',
  telefone_alternativo: '',
  email: '',
  provincia: '',
  distrito: '',
  bairro: '',
  morada: '',
  actividade: '',
  local_trabalho: '',
  rendimento_declarado: '',
  risco_cliente: 'medio',
  estado: 'activo',
  observacoes: '',
}

/** Converte um valor numeric da base para texto do formulário ("15 000,00") */
export function dinheiroParaForm(v: string | null): string {
  if (v === null || v === undefined || v === '') return ''
  return new Decimal(v).toFixed(2).replace('.', ',')
}

export const esquemaReferencia = z.object({
  nome: z.string().trim().min(3, 'Indique o nome.').max(200),
  telefone: telefoneObrigatorio,
  relacao: z.string().trim().min(2, 'Indique a relação (ex.: irmão, vizinho).').max(60),
  morada: textoOpcional(300),
})
export type FormReferencia = z.input<typeof esquemaReferencia>
