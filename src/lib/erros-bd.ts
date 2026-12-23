// Converte erros do PostgREST/Postgres em mensagens em português
import type { PostgrestError } from '@supabase/supabase-js'

const RESTRICOES: Record<string, string> = {
  clientes_bi_uk: 'Já existe um cliente com este número de BI.',
  clientes_nuit_uk: 'Já existe um cliente com este NUIT.',
  grupos_nome_uk: 'Já existe um grupo com este nome.',
  grupo_membros_pkey: 'Este cliente já é membro do grupo.',
  grupo_membros_representante_uk: 'O grupo já tem um representante. Altere primeiro o papel do actual.',
  clientes_bi_numero_check: 'Número de BI inválido (12 dígitos e uma letra).',
  clientes_nuit_check: 'NUIT inválido (9 dígitos).',
  clientes_telefone_check: 'Telefone inválido (ex.: 84 123 4567).',
  cliente_referencias_telefone_check: 'Telefone da referência inválido.',
  renegociacoes_uma_proposta_uidx: 'Já existe uma proposta de renegociação por decidir para este empréstimo.',
  cobrancas_uma_aberta_uidx: 'Este empréstimo já tem uma cobrança aberta.',
  acordos_um_activo_uidx: 'Este empréstimo já tem um acordo de pagamento activo.',
}

export function erroBD(erro: PostgrestError | { message: string; code?: string } | null | undefined): Error {
  if (!erro) return new Error('Ocorreu um erro inesperado.')
  const msg = erro.message ?? ''
  for (const [restricao, texto] of Object.entries(RESTRICOES)) {
    if (msg.includes(restricao)) return new Error(texto)
  }
  if (erro.code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return new Error(
      'Sem permissão para esta operação. Verifique o seu perfil, o dispositivo registado e a validade da licença.',
    )
  }
  if (erro.code === 'PGRST202' || erro.code === '42883') {
    return new Error('Esta função ainda não existe na base de dados: falta aplicar a migração mais recente no Supabase.')
  }
  if (erro.code === '23503') return new Error('O registo está ligado a outros dados e não pode ser alterado assim.')
  if (erro.code === '23514') return new Error('Há dados com formato inválido. Reveja o formulário.')
  if (/failed to fetch|network/i.test(msg)) return new Error('Sem ligação ao servidor. Verifique a internet.')
  return new Error(msg || 'Ocorreu um erro inesperado.')
}
