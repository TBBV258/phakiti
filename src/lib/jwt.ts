// Leitura (sem validação) do payload do JWT — a validação é feita no servidor.
export interface ClaimsPhakiti {
  sub?: string
  session_id?: string
  instituicao_id?: string | null
  perfil?: string | null
  device_id?: string | null
}

export function lerClaims(token: string | undefined | null): ClaimsPhakiti {
  if (!token) return {}
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '='))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    )
    return JSON.parse(json) as ClaimsPhakiti
  } catch {
    return {}
  }
}
