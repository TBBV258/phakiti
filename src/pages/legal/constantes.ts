/**
 * Versão dos documentos legais. Alterar quando o texto mudar: a versão aceite fica
 * registada na conta do utilizador (user_metadata.termos_versao).
 */
export const VERSAO_LEGAL = '2026-12-07'
export const DATA_LEGAL = '7 de Dezembro de 2026'

/**
 * Dados da entidade que explora o Phakiti. A empresa ainda está por constituir: enquanto os
 * campos estiverem a null, as páginas dizem isso e encaminham os pedidos para o Suporte.
 * TODO(confirmar): preencher quando a empresa existir (denominação, NUIT, sede, emails).
 */
export const ENTIDADE: {
  nome: string | null
  nuit: string | null
  sede: string | null
  email: string | null
  emailPrivacidade: string | null
} = {
  nome: null,
  nuit: null,
  sede: null,
  email: null,
  emailPrivacidade: null,
}

/** "Empresa X, NUIT 123, com sede em Maputo" ou o aviso de que está em constituição */
export function identificacaoEntidade(): string {
  if (!ENTIDADE.nome) return 'a entidade promotora do Phakiti, actualmente em constituição'
  return [ENTIDADE.nome, ENTIDADE.nuit && `NUIT ${ENTIDADE.nuit}`, ENTIDADE.sede && `com sede em ${ENTIDADE.sede}`]
    .filter(Boolean)
    .join(', ')
}

/** Por onde chegam os pedidos: email, quando existir; até lá, o Suporte da plataforma */
export function canalContacto(privacidade = false): string {
  const email = privacidade ? (ENTIDADE.emailPrivacidade ?? ENTIDADE.email) : ENTIDADE.email
  return email ?? 'o Suporte, dentro da plataforma (menu Suporte), ou o contacto indicado na página inicial'
}
