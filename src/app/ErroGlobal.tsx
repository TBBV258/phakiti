// Apanha erros de desenho de qualquer página, para não ficar um ecrã branco.
// O caso mais comum é uma página antiga a pedir um ficheiro que já não existe depois de uma
// actualização do site: aí recarrega uma vez sozinho.
import React from 'react'
import { RefreshCw } from 'lucide-react'
import { SimboloPhakiti } from '@/components/marca'

const CHAVE_RECARGA = 'phakiti-recarga-automatica'

function ficheiroDesactualizado(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e)
  return /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch dynamically/i.test(m)
}

interface Estado {
  erro: Error | null
}

export class ErroGlobal extends React.Component<{ children: React.ReactNode }, Estado> {
  state: Estado = { erro: null }

  static getDerivedStateFromError(erro: Error): Estado {
    return { erro }
  }

  componentDidCatch(erro: Error) {
    // Uma só recarga automática por sessão do separador, para não entrar em ciclo
    if (ficheiroDesactualizado(erro) && !sessionStorage.getItem(CHAVE_RECARGA)) {
      sessionStorage.setItem(CHAVE_RECARGA, '1')
      window.location.reload()
      return
    }
    console.error('Erro não tratado na página:', erro)
  }

  render() {
    if (!this.state.erro) return this.props.children
    const actualizacao = ficheiroDesactualizado(this.state.erro)
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <div role="alert" className="max-w-md space-y-4 text-center">
          <SimboloPhakiti className="mx-auto h-12 w-12" />
          <h1 className="text-xl font-semibold">
            {actualizacao ? 'Há uma versão nova do Phakiti' : 'Esta página teve um problema'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {actualizacao
              ? 'Recarregue para continuar com a versão mais recente.'
              : 'Os seus dados estão seguros. Recarregue a página; se o problema continuar, contacte o suporte.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(CHAVE_RECARGA)
                window.location.reload()
              }}
              className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <RefreshCw size={16} />
              Recarregar
            </button>
            <a
              href={import.meta.env.BASE_URL}
              className="inline-flex h-11 items-center rounded-md border border-border px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Página inicial
            </a>
          </div>
        </div>
      </main>
    )
  }
}
