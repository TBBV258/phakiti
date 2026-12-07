// Marca do Phakiti: símbolo (P com barras) em PNG transparente, servido a partir de /public.
import { cn } from '@/lib/utils'

export const URL_SIMBOLO = `${import.meta.env.BASE_URL}logo-simbolo.png`
export const URL_LOGO = `${import.meta.env.BASE_URL}logo.png`

/**
 * Símbolo da marca. Em fundos escuros usar `fundo` para o colocar num quadrado branco,
 * porque as barras escuras do símbolo não se distinguem do preto.
 */
export function SimboloPhakiti({ className, fundo = false }: { className?: string; fundo?: boolean }) {
  const img = <img src={URL_SIMBOLO} alt="" aria-hidden className={cn('h-8 w-8 object-contain', !fundo && className)} />
  if (!fundo) return img
  return (
    <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg bg-white p-1', className)}>
      <img src={URL_SIMBOLO} alt="" aria-hidden className="h-full w-full object-contain" />
    </span>
  )
}
