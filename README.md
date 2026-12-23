# Phakiti - Plataforma SaaS de Microcrédito para Moçambique

**Autor:** Ivan Paulo Cossa

Plataforma SaaS moderna, multi-instituição (multi-tenant) e compatível com as normas do **Banco de Moçambique** (Avisos 8/GBM/2020, 9/GBM/2020 e 10/GBM/2020, Lei n.º 20/2020). Desenvolvida em **React 19 + TypeScript + Vite + Tailwind CSS 4 + shadcn/ui** ligada ao **Supabase**.

---

## 📌 Visão Geral da Arquitectura e Protótipos

O projecto integra dois grandes portais funcionais concebidos inicialmente em protótipos interactivos e integrados no ecossistema modular React:

`
phakiti/
├── saas/saas.html                   # Protótipo do Portal da Instituição (Tenant)
├── superadmin/superadmin.html       # Protótipo da Plataforma Central (Super Admin)
├── implementação/
│   └── PHAKITI_Plano_Implementacao.md # Plano mestre de arquitectura e implementação (10 fases)
└── src/
    ├── app/                         # AppShell e layout do Portal da Instituição
    ├── pages/                       # Landing page e páginas públicas (landing e termos)
    ├── modules/                     # Módulos de negócio da Instituição (/app/*)
    ├── components/ui/               # Biblioteca de componentes shadcn/ui
    └── lib/                         # Clientes Supabase, money.ts (decimal.js) e amortização
`

---

## 🏛️ 1. Portal da Instituição (Tenant SaaS) — saas/saas.html

O protótipo [saas/saas.html](file:///P:/saas/saas.html) é a base de interface para os operadores e gestores das instituições de microcrédito. No React, é servido sob o layout unificado [src/app/AppShell.tsx](file:///P:/src/app/AppShell.tsx) com rotas protegidas em /app/*:

| Secção em saas.html | Rota React | Módulo / Componente React | Descrição Funcional |
|---|---|---|---|
| #pg-dashboard | /app | src/modules/dashboard/DashboardPage.tsx | KPIs de carteira, gráfico Desembolsos vs Recuperações, prestações a vencer e alertas de cobrança. |
| #pg-emprestimos | /app/emprestimos | src/modules/emprestimos/EmprestimosPage.tsx | Carteira activa, simulador com TAN/TAEG, taxas, prazos, cálculo Flat/Saldo Devedor/Price e emissão de FINC. |
| #pg-clientes | /app/clientes | src/modules/clientes/ClientesPage.tsx | Gestão de clientes particulares e grupos solidários, validação de BI e NUIT moçambicanos, uploads de comprovativos. |
| #pg-pagamentos | /app/pagamentos | src/modules/pagamentos/PagamentosPage.tsx | Registo com comprovativo de transferência bancária obrigatório, confirmação de caixa, alocação (mora > juros > capital). |
| #pg-cobrancas | /app/cobranca | src/modules/cobranca/CobrancaPage.tsx | Gestão de incumprimentos por escalão de atraso, acordos de pagamento, disparo de notificações por SMS e WhatsApp. |
| #pg-relatorios | /app/relatorios | src/modules/relatorios/RelatoriosPage.tsx | Balancetes de carteira, mapa de provisões por classe de risco, extractos de clientes e exportação PDF/Excel. |
| #pg-utilizadores | /app/utilizadores | src/modules/utilizadores/UtilizadoresPage.tsx | Controlo de acessos da instituição (Admin, Gestor de Crédito, Caixa, Cobrador) e limite de dispositivos (1 PC, 2 telemóveis, 1 tablet). |
| #pg-configuracoes | /app/configuracoes | src/modules/configuracoes/ConfiguracoesPage.tsx | Dados da instituição, certificado de registo no BM, taxa de mora padrão e políticas de tolerância. |
| *(Legal BM)* | /app/reclamacoes | src/modules/reclamacoes/ReclamacoesPage.tsx | Livro de reclamações obrigatório (Aviso 9/GBM/2020), prazos 30+10 dias e reporte mensal. |

---

## 👑 2. Portal Global Super Admin — superadmin/superadmin.html

O protótipo [superadmin/superadmin.html](superadmin/superadmin.html) serviu de base à interface (Fase 8 do plano). No React, tudo está numa só página, /superadmin ([src/modules/superadmin/SuperAdminPage.tsx](src/modules/superadmin/SuperAdminPage.tsx)), restrita ao papel super_admin e organizada em separadores:

| Separador | Componente | O que faz |
|---|---|---|
| Métricas | Paineis.tsx → MetricasGlobais | Receita de licenças do mês, licenças activas e em teste, instituições, clientes e empréstimos activos, tickets abertos. |
| Instituições | SuperAdminPage.tsx (+ DispositivosInstituicao) | Lista de instituições, suspender/reactivar (com motivo na auditoria), prolongar licenças, utilizadores e dispositivos de cada instituição, libertar a vaga de um dispositivo. |
| Pagamentos de licença | Paineis.tsx → PagamentosLicencaSA | Ver o comprovativo e aprovar (activa ou prolonga as licenças pelos meses pagos) ou rejeitar com motivo. |
| Suporte | Paineis.tsx → TicketsSA | Tickets de todas as instituições por prioridade; responder e mudar estado e prioridade. |

Do lado da instituição, o administrador envia pagamentos em /app/licenca e qualquer utilizador abre tickets em /app/suporte.

Ainda não existem: monitorização de infraestrutura (jobs pg_cron, estado da base de dados) e auditoria global numa página própria.

----

## 🎨 3. Design System e Identidade Visual

A paleta segue o logótipo do Phakiti e está definida como tokens em src/index.css, com **tema claro e escuro** (o utilizador escolhe claro, escuro ou o do sistema; a escolha fica guardada no dispositivo):

* **Verde-petróleo (#006066)**: cor primária — botões, ligações e item activo do menu.
* **Petróleo escuro (#264044)**: marca e texto de destaque.
* **Dourado (#F7B500)**: acento do logótipo, usado com moderação (ex.: PAR 30 nos gráficos).
* **Superfícies claras (#F6FAFA / #FFFFFF)** e, no tema escuro, petróleo profundo (#0D1314 / #141C1E).
* **Tipos de letra**: Wix Madefor Display (títulos), Instrument Sans (texto) e Red Hat Mono (valores e códigos), alojados com a app para funcionarem offline.

---
## 🛠️ 4. Regras Obrigatórias de Desenvolvimento (AGENTS.md)

* **Moeda e Cálculos Financeiros**: Sempre **MZN** (Meticais). Usar estritamente decimal.js (através de src/lib/money.ts). **Nunca** usar o tipo primitivo 
umber do JavaScript para montantes monetários.
* **Multi-tenancy e RLS**: Toda a tabela de negócio contém obrigatoriamente a coluna instituicao_id e políticas de Row Level Security (RLS) que impedem o cruzamento de dados entre operadores.
* **Append-Only Financeiro**: Nenhuma operação financeira (pagamento, juro, encargo) pode ser apagada; correcções são efectuadas exclusivamente por estorno documentado.
* **Dispositivos**: Limite restrito por utilizador (1 PC, 2 telemóveis, 1 tablet), validado no backend antes da emissão de tokens.
* **Supabase Client**: Configurado em src/lib/supabase.ts (com compatibilidade para src/utils/supabase.ts).

---

## 🚀 5. Como Executar Localmente

### Pré-requisitos
* Node.js v20+ / Antigravity Node
* Conta ou instância Supabase configurada com as chaves no ficheiro .env

### Instalação e Execução
`ash
# Instalar dependências
npm install

# Iniciar servidor de desenvolvimento Vite
npm run dev
`

A aplicação estará acessível em http://localhost:5173:
* / — Landing Page institucional com adesão ao teste de 45 dias
* /app — Portal da Instituição de Microcrédito (SaaS)
* /superadmin — Portal Central de Administração da Plataforma

### Testes
```bash
npm test                 # cálculo e fila offline (Vitest)
npx playwright test      # navegador: páginas públicas, CSP e PDF
```

Testes da base de dados, publicação, domínio e cópias de segurança: ver
[implementação/PRODUCAO.md](implementação/PRODUCAO.md). Segurança: [implementação/SEGURANCA.md](implementação/SEGURANCA.md).

---

## ✍️ Autor

**Ivan Paulo Cossa** — concepção e desenvolvimento do Phakiti.
