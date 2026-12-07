import { z } from 'zod'
import { supabase } from '@/lib/supabase'

export const esquemaInstituicao = z.object({
  nomeInstituicao: z.string().trim().min(2, 'Indique o nome da instituição.').max(200),
  nuit: z
    .string()
    .transform((v) => v.replace(/\s/g, ''))
    .pipe(z.string().regex(/^\d{9}$/, 'O NUIT tem 9 dígitos.')),
  nrRegistoBm: z.string().trim().min(1, 'Obrigatório para operadores de microcrédito.').max(60),
  contacto: z.string().trim().max(60).optional(),
  morada: z.string().trim().max(300).optional(),
  nomeAdmin: z.string().trim().min(2, 'Indique o seu nome.').max(120),
})

export type DadosInstituicao = z.output<typeof esquemaInstituicao>

/** Chave em user_metadata quando o email ainda não foi confirmado no registo */
export const CHAVE_REGISTO_PENDENTE = 'registo_pendente'

export async function concluirRegistoInstituicao(d: DadosInstituicao): Promise<void> {
  const { error } = await supabase.rpc('concluir_registo_instituicao', {
    p_nome_instituicao: d.nomeInstituicao,
    p_nuit: d.nuit,
    p_nr_registo_bm: d.nrRegistoBm,
    p_contacto: d.contacto ?? '',
    p_morada: d.morada ?? '',
    p_nome_admin: d.nomeAdmin,
  })
  if (error) throw new Error(error.message)
  // Limpa o registo pendente guardado no signUp
  await supabase.auth.updateUser({ data: { [CHAVE_REGISTO_PENDENTE]: null } })
}

export function registoPendente(metadata: Record<string, unknown> | undefined): DadosInstituicao | null {
  const bruto = metadata?.[CHAVE_REGISTO_PENDENTE]
  if (!bruto) return null
  const r = esquemaInstituicao.safeParse(bruto)
  return r.success ? r.data : null
}
