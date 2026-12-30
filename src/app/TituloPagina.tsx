// Título do separador por página, e "noindex" fora das páginas públicas
// (o portal e o Super Admin não devem aparecer em motores de busca).
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { ROTAS_PUBLICAS } from '@/lib/estatisticas'

const MARCA = 'Phakiti'
const INICIAL = 'Phakiti — Plataforma SaaS de Microcrédito para Moçambique'

const TITULOS: [RegExp, string][] = [
  [/^\/login$/, 'Entrar'],
  [/^\/registar$/, 'Criar conta'],
  [/^\/recuperar$/, 'Recuperar palavra-passe'],
  [/^\/nova-palavra-passe$/, 'Nova palavra-passe'],
  [/^\/termos$/, 'Termos de utilização'],
  [/^\/privacidade$/, 'Política de privacidade'],
  [/^\/boas-vindas$/, 'Boas-vindas'],
  [/^\/dispositivo$/, 'Registar dispositivo'],
  [/^\/superadmin/, 'Super Admin'],
  [/^\/app$/, 'Painel'],
  [/^\/app\/conta/, 'A minha conta'],
  [/^\/app\/clientes\/novo/, 'Novo cliente'],
  [/^\/app\/clientes\/importar/, 'Importar clientes'],
  [/^\/app\/clientes/, 'Clientes'],
  [/^\/app\/grupos/, 'Grupos'],
  [/^\/app\/emprestimos\/simulador/, 'Simulador'],
  [/^\/app\/emprestimos\/produtos/, 'Produtos de crédito'],
  [/^\/app\/emprestimos/, 'Empréstimos'],
  [/^\/app\/pagamentos/, 'Pagamentos'],
  [/^\/app\/cobranca/, 'Cobrança'],
  [/^\/app\/reclamacoes/, 'Reclamações'],
  [/^\/app\/relatorios/, 'Relatórios'],
  [/^\/app\/configuracoes/, 'Configurações'],
  [/^\/app\/licenca/, 'Licença'],
  [/^\/app\/suporte/, 'Suporte'],
]

export function TituloPagina() {
  const { pathname } = useLocation()
  useEffect(() => {
    const caminho = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
    const t = TITULOS.find(([r]) => r.test(caminho))?.[1]
    document.title = t ? `${t} · ${MARCA}` : INICIAL
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!ROTAS_PUBLICAS.has(caminho)) {
      if (!robots) {
        robots = document.createElement('meta')
        robots.name = 'robots'
        document.head.appendChild(robots)
      }
      robots.content = 'noindex, nofollow'
    } else robots?.remove()
  }, [pathname])
  return null
}
