// Endereço que não existe no Phakiti.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { SimboloPhakiti } from '@/components/marca'

export default function NaoEncontradaPage() {
  useEffect(() => {
    document.title = 'Página não encontrada · Phakiti'
  }, [])
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="max-w-md space-y-4 text-center">
        <SimboloPhakiti className="mx-auto h-12 w-12" />
        <p className="font-mono text-sm text-muted-foreground">Erro 404</p>
        <h1 className="text-2xl font-semibold">Página não encontrada</h1>
        <p className="text-sm text-muted-foreground">O endereço pode estar errado ou a página mudou de sítio.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link to="/" className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            Página inicial
          </Link>
          <Link to="/app" className="inline-flex h-11 items-center rounded-md border border-border px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            Entrar no portal
          </Link>
        </div>
      </div>
    </main>
  )
}
