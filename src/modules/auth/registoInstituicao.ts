import { z } from 'zod'
import { supabase } from '@/lib/supabase'

/** Telefone moçambicano: móvel 82–87 ou fixo 2x → "+258XXXXXXXXX" (null se inválido) */
export function normalizarContacto(valor: string): string | null {
  let d = valor.replace(/[\s\-().]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('258') && d.length >= 11) d = d.slice(3)
  return /^(8[2-7]\d{7}|2\d{7})$/.test(d) ? `+258${d}` : null
}

/** Dados obrigatórios preenchidos no onboarding (página /boas-vindas) */
export const esquemaInstituicao = z.object({
  nomeInstituicao: z.string().trim().min(2, 'Indique o nome da instituição.').max(200),
  nuit: z
    .string()
    .transform((v) => v.replace(/\s/g, ''))
    .pipe(z.string().regex(/^\d{9}$/, 'O NUIT tem 9 dígitos.')),
  nrRegistoBm: z.string().trim().min(1, 'Obrigatório para operadores de microcrédito.').max(60),
  contacto: z
    .string()
    .trim()
    .min(1, 'Indique o telefone da instituição.')
    .transform((v, ctx) => {
      const n = normalizarContacto(v)
      if (!n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Telefone inválido (ex.: 84 123 4567 ou 21 123 456).' })
        return z.NEVER
      }
      return n
    }),
  provincia: z.string().trim().min(1, 'Escolha a província.'),
  cidade: z.string().trim().min(2, 'Indique o distrito ou cidade.').max(80),
  endereco: z.string().trim().min(3, 'Indique o endereço (avenida, rua, n.º).').max(200),
  nomeAdmin: z.string().trim().min(2, 'Indique o seu nome.').max(120),
})

export type EntradaInstituicao = z.input<typeof esquemaInstituicao>
export type DadosInstituicao = z.output<typeof esquemaInstituicao>

/** Morada guardada na instituição: "Endereço, Cidade, Província" */
export function moradaCompleta(d: Pick<DadosInstituicao, 'endereco' | 'cidade' | 'provincia'>): string {
  return [d.endereco, d.cidade, d.provincia].map((s) => s.trim()).filter(Boolean).join(', ')
}

export async function concluirRegistoInstituicao(d: DadosInstituicao): Promise<void> {
  const { error } = await supabase.rpc('concluir_registo_instituicao', {
    p_nome_instituicao: d.nomeInstituicao,
    p_nuit: d.nuit,
    p_nr_registo_bm: d.nrRegistoBm,
    p_contacto: d.contacto,
    p_morada: moradaCompleta(d),
    p_nome_admin: d.nomeAdmin,
  })
  if (error) throw new Error(error.message)
  // Limpa dados de registo antigos guardados no signUp (versões anteriores)
  await supabase.auth.updateUser({ data: { registo_pendente: null } })
}

/** Valores iniciais do onboarding a partir do que foi indicado no registo */
export function valoresIniciais(metadata: Record<string, unknown> | undefined): EntradaInstituicao {
  const m = metadata ?? {}
  // compatibilidade com contas criadas com o registo antigo (todos os dados no signUp)
  const antigo = (m.registo_pendente ?? {}) as Record<string, string | undefined>
  return {
    nomeInstituicao: (m.nome_instituicao as string) ?? antigo.nomeInstituicao ?? '',
    nomeAdmin: (m.nome as string) ?? antigo.nomeAdmin ?? '',
    nuit: antigo.nuit ?? '',
    nrRegistoBm: antigo.nrRegistoBm ?? '',
    contacto: antigo.contacto ?? '',
    endereco: antigo.morada ?? '',
    provincia: '',
    cidade: '',
  }
}
