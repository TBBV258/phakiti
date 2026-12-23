// Traduz mensagens do Supabase Auth/PostgREST para português
const MAPA: [RegExp, string][] = [
  [/invalid login credentials/i, 'Email ou palavra-passe incorrectos.'],
  [/email not confirmed/i, 'Confirme o seu email antes de entrar (veja a caixa de entrada).'],
  [/user already registered|already been registered/i, 'Já existe uma conta com este email. Entre ou recupere a palavra-passe.'],
  [/password should be at least (\d+)/i, 'A palavra-passe é demasiado curta.'],
  [/new password should be different/i, 'A nova palavra-passe tem de ser diferente da anterior.'],
  [/rate limit|too many requests|security purposes/i, 'Demasiadas tentativas. Aguarde um pouco e tente de novo.'],
  [/failed to fetch|network/i, 'Sem ligação ao servidor. Verifique a internet.'],
  [/weak password|pwned/i, 'Palavra-passe fraca. Escolha uma mais segura.'],
  [/auth session missing|jwt expired/i, 'A sessão expirou. Entre novamente.'],
]

export function traduzirErro(erro: unknown): string {
  const msg = erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : ''
  for (const [re, pt] of MAPA) if (re.test(msg)) return pt
  return msg || 'Ocorreu um erro inesperado.'
}
