# PHAKITI — Plano de Implementação (React + Supabase no Antigravity IDE)

Plataforma SaaS de microcrédito em português (Moçambique), multi-instituição, com todos os módulos funcionais, ligada ao Supabase.

> **Legenda:** itens marcados **(confirmar)** precisam de validação por um jurista moçambicano, pelo Banco de Moçambique (BM) ou pelo auditor da instituição. Este documento não é aconselhamento jurídico.

---

## Índice

1. Decisões já tomadas
2. Enquadramento legal (o que foi verificado)
3. Arquitectura e stack
4. Multi-tenancy e segurança
5. Licenças, trial e dispositivos
6. Modelo de dados
7. Módulos funcionais (detalhe)
8. Perfis e permissões
9. Offline (PWA)
10. Interface: componentes React fornecidos
11. Plano por fases com prompts para o Antigravity
12. Testes e critérios de aceitação
13. Pendências e itens a confirmar

---

## 1. Decisões já tomadas

| Tema | Decisão |
|---|---|
| Base de dados | Um único projecto Supabase partilhado; isolamento por `instituicao_id` |
| Licença | Por utilizador. Cada utilizador regista 1 PC, 2 telemóveis e 1 tablet; fora destes dispositivos não há acesso |
| Trial | 45 dias, com avisos aos 30, 15, 5, 3 e 1 dias (assumido: dias restantes) |
| Condições de crédito | Variam por instituição; o utilizador escolhe as opções em cada contrato |
| Garantias | Sim; registo no notário e carregamento do processo no sistema |
| Documentos do cliente | BI, NUIT, declaração do bairro, registo criminal (valores elevados), prova de pertença dos bens |
| Renegociação | Com opções (ver 7.5) |
| Grupos | Opções com os trâmites legais de Moçambique |
| Pagamentos | Apenas transferências, com comprovativo carregado |
| M-Pesa | Sem API disponível; fora do âmbito inicial |
| SMS | Fornecedor por decidir; interface independente do fornecedor |
| Perfis | Definidos neste documento (secção 8) |
| Filiais | Não existem |
| Funcionamento | Online e offline |
| Protótipos | HTML só na fase de teste; produto final em React |

---

## 2. Enquadramento legal (o que foi verificado)

### 2.1 Fontes consultadas

- Lei n.º 20/2020, de 31 de Dezembro (Lei das Instituições de Crédito e Sociedades Financeiras) — bancomoc.mz
- Decreto n.º 50/2024, de 11 de Julho (Regulamento da Lei) — bancomoc.mz
- Decreto n.º 57/2004 (Regulamento das Microfinanças)
- Aviso n.º 8/GBM/2020 (concessão de crédito por operadores de microcrédito), Aviso n.º 9/GBM/2020 (tratamento de reclamações), Aviso n.º 10/GBM/2020 (agentes bancários) — https://bancomoc.mz/media/qaxe2a3f/aviso_8_9_10_2020.pdf
- Requisitos de registo de operadores de microcrédito (BM) — https://www.bancomoc.mz/media/svzamhyz/registo-de-operadores-de-microcr%C3%A9dito-e-organiza%C3%A7%C3%B5es-de-poupan%C3%A7a-e-empr%C3%A9stimo.pdf
- Fichas de Informação Normalizada de Crédito (FINC) de bancos comerciais em Moçambique, usadas apenas como **referência de mercado**

Fontes de Angola (Decreto Presidencial 89/23) e do Brasil apareceram nas pesquisas e foram **descartadas**.

### 2.2 Regras que o sistema deve respeitar

| # | Regra | Impacto no sistema |
|---|---|---|
| L1 | Operadores de microcrédito só concedem crédito por desembolso e não podem assumir obrigações por assinatura em nome dos clientes (garantias, avales, outros compromissos) — Aviso 8/2020 | Não existe produto de "garantia bancária" ou "aval prestado". Só desembolso |
| L2 | Livro de reclamações físico ou electrónico; resposta em 30 dias, prorrogável por 10 dias com justificação; arquivo mínimo de 5 anos; relatório mensal ao BM até ao dia 15 — Aviso 9/2020 | Módulo de Reclamações com prazos, alertas e relatório mensal. Aplicação exacta a operadores de microcrédito **(confirmar)** |
| L3 | Serviço de reclamações com autonomia face às áreas de negócio — Aviso 9/2020 | Perfil "Reclamações" separado |
| L4 | Crédito tipo 4: vencido há mais de 3 meses; tipo 5: abatido ao activo — Aviso 10/2020 (definições) | Limiares mínimos da classificação de risco |
| L5 | Operadores de microcrédito requerem registo no BM | Onboarding da instituição pede número/certificado de registo no BM |
| L6 | Juro de mora máximo de 2% sobre a prestação vencida e imposto de selo de 0,03% (prazo < 1 ano) e 0,40% (prazo ≥ 1 ano) aparecem nas FINC dos bancos | Valores de referência pré-configurados; aplicabilidade ao microcrédito **(confirmar)** |
| L7 | Os bancos apresentam FINC com TAN e TAEG e referência à Central de Registo de Garantias Mobiliárias | O simulador gera uma ficha equivalente (FINC) para o cliente assinar |

### 2.3 O que NÃO foi possível confirmar

- Percentagens oficiais de provisão por classe de crédito → ficam configuráveis e vazias até validação.
- Limiares intermédios entre as classes 1 e 4 → ficam configuráveis (defaults na secção 7.7).
- Taxas de juro praticadas pelos operadores em Maputo → sem dados públicos fiáveis; **não há taxa por defeito**.
- Formato exacto dos relatórios que o BM exige aos operadores → pedir o modelo ao BM/Departamento de Supervisão.
- Minutas de contrato, garantias e crédito solidário → validar com jurista.
- Lei de protecção de dados pessoais aplicável → validar com jurista.

---

## 3. Arquitectura e stack

### 3.1 Frontend

- Vite + React 18 + TypeScript
- Tailwind CSS 4 + shadcn/ui (Radix) + `tw-animate-css`
- React Router (rotas protegidas por perfil)
- TanStack Query (cache e estado do servidor)
- React Hook Form + Zod (formulários e validação)
- Recharts (gráficos, via componente `chart` do shadcn)
- lucide-react (ícones)
- `vite-plugin-pwa` + Dexie (IndexedDB) para offline
- `date-fns` (locale pt), `decimal.js` (cálculos financeiros, **nunca** `number` para dinheiro)

### 3.2 Backend (Supabase)

- Postgres com RLS em todas as tabelas
- Supabase Auth (email/palavra-passe) com Auth Hook para claims (`instituicao_id`, `perfil`, `device_id`)
- Storage privado (comprovativos, documentos, garantias)
- Edge Functions: registo de dispositivo, jobs de cobrança, envio de SMS, geração de PDF
- `pg_cron` para: marcar atrasos, calcular mora, classificar risco, avisos de trial
- Triggers de auditoria

### 3.3 Estrutura de pastas (frontend)

```
src/
  app/                 # router, providers, layouts
  components/ui/       # shadcn (button, card, sheet, chart, ...)
  modules/
    auth/
    licenca/
    clientes/
    emprestimos/
    garantias/
    pagamentos/
    cobranca/
    reclamacoes/
    relatorios/
    configuracoes/
    superadmin/
  lib/
    supabase.ts
    money.ts           # decimal.js helpers
    amortizacao.ts     # flat, saldo devedor, price
    offline/           # outbox, sync, db (Dexie)
  pages/landing/
supabase/
  migrations/
  functions/
AGENTS.md              # regras do projecto para o Antigravity
```

### 3.4 Convenções

- Idioma da UI: português de Moçambique. Moeda: MZN, formato `1 234,56 MT`.
- IDs `uuid` gerados no cliente (necessário para offline e idempotência).
- Dinheiro em `numeric(18,2)`; taxas em `numeric(9,6)`.
- Datas em UTC na base; apresentação em `Africa/Maputo`.
- Nenhuma lógica financeira só no frontend: cálculos críticos replicados em funções SQL ou Edge Functions.

---

## 4. Multi-tenancy e segurança

- Todas as tabelas de negócio têm `instituicao_id uuid not null`.
- RLS: `instituicao_id = auth_instituicao_id()`, função que lê o claim do JWT.
- Perfil `super_admin` fora das instituições, com políticas próprias.
- Funções auxiliares (`security definer`, `search_path` fixo):
  - `auth_instituicao_id()`
  - `auth_perfil()`
  - `tem_permissao(text)`
  - `dispositivo_valido()` — verifica claim `device_id` activo
  - `licenca_activa()` — trial/licença não expirados
- Storage: buckets privados; caminho `instituicao_id/cliente_id/...`; políticas por pasta; acesso por URL assinada de curta duração.
- Auditoria: tabela `auditoria` + triggers (inserir/alterar/apagar) com `user_id`, `device_id`, `antes`, `depois`.
- Operações financeiras são **append-only** (pagamentos, movimentos); correcções por estorno, nunca por `update`/`delete`.
- Chaves de serviço (SMS, etc.) apenas em Edge Functions.
- Backups diários e teste de restauro antes da produção.
- Testes automáticos de isolamento: utilizador da instituição A nunca lê dados da B.

---

## 5. Licenças, trial e dispositivos

### 5.1 Licença por utilizador

Tabela `licencas`: uma por utilizador, com estado (`trial`, `activa`, `expirada`, `suspensa`), datas, e limites de dispositivos.

### 5.2 Trial de 45 dias

- Início no primeiro login do administrador da instituição (ou ao criar a instituição).
- Avisos quando faltam **30, 15, 5, 3 e 1** dias:
  - banner persistente na app;
  - notificação ao administrador (email e/ou SMS conforme disponível);
  - registo em `avisos_licenca` para não repetir.
- Ao expirar: **bloqueio de novas operações** (criar clientes, empréstimos, pagamentos), mantendo leitura e exportação por um período configurável **(confirmar)**.
- `pg_cron` diário calcula dias restantes e gera os avisos.

### 5.3 Limite de dispositivos (1 PC, 2 telemóveis, 1 tablet)

Tabela `dispositivos`:

| Campo | Descrição |
|---|---|
| id | uuid |
| user_id | utilizador dono |
| tipo | enum `pc`, `telemovel`, `tablet` |
| device_key_hash | hash da chave gerada no dispositivo |
| nome | ex.: "PC escritório" |
| estado | `activo`, `pendente`, `revogado` |
| registado_em / ultimo_acesso | datas |

Fluxo:

1. No primeiro acesso, a app gera um par de chaves (WebCrypto, não exportável) guardado em IndexedDB.
2. No login, envia a chave pública e o tipo declarado.
3. Edge Function `registar_dispositivo`:
   - se o dispositivo já existe e está `activo` → autoriza;
   - se há vaga para esse tipo → regista (como `activo` ou `pendente` de aprovação do administrador, configurável);
   - se não há vaga → recusa com mensagem clara.
4. Auth Hook coloca `device_id` no JWT; a função `dispositivo_valido()` é chamada pelas políticas RLS.
5. Administrador pode revogar/libertar vagas.

**Limitações assumidas:**

- O browser não lê hardware: se o utilizador limpar os dados do browser, perde a identidade do dispositivo e o administrador tem de libertar a vaga.
- O tipo (PC/telemóvel/tablet) é declarado e validado por heurística (user agent, ecrã); é contornável por utilizadores determinados. A aprovação pelo administrador reduz o risco.

---

## 6. Modelo de dados

### 6.1 Núcleo e acesso

| Tabela | Campos principais |
|---|---|
| `instituicoes` | id, nome, nuit, nr_registo_bm, certificado_bm_url, morada, contacto, estado, configuracoes (jsonb) |
| `perfis` | user_id (fk auth.users), instituicao_id, nome, papel, activo |
| `papeis_permissoes` | papel, permissao |
| `licencas` | user_id, instituicao_id, estado, inicio, fim, trial_fim |
| `avisos_licenca` | licenca_id, dias_restantes, enviado_em, canal |
| `dispositivos` | ver 5.3 |
| `auditoria` | id, instituicao_id, user_id, device_id, tabela, registo_id, accao, antes, depois, criado_em |

### 6.2 Clientes

| Tabela | Campos principais |
|---|---|
| `clientes` | id, instituicao_id, tipo (singular/grupo), nome, bi_numero, bi_validade, nuit, data_nascimento, estado_civil, morada, bairro, telefone, email, actividade, rendimento_declarado, risco_cliente, estado |
| `cliente_documentos` | cliente_id, tipo (bi, nuit, declaracao_bairro, registo_criminal, prova_bens, outro), ficheiro_url, validade, verificado_por |
| `cliente_referencias` | cliente_id, nome, telefone, relacao |
| `grupos` | id, nome, representante_id, acta_url, termo_solidario_url, estado |
| `grupo_membros` | grupo_id, cliente_id, papel |

### 6.3 Crédito

| Tabela | Campos principais |
|---|---|
| `produtos_credito` | id, instituicao_id, nome, metodo_juro, periodicidades_permitidas, taxa_min/max, prazo_min/max, valor_min/max, regras_mora, encargos (jsonb), exige_garantia_acima_de, exige_registo_criminal_acima_de, activo |
| `emprestimos` | id, instituicao_id, cliente_id/grupo_id, produto_id, valor_pedido, valor_aprovado, taxa, metodo_juro, periodicidade, nr_prestacoes, carencia_dias, data_desembolso, estado (pedido, em_analise, aprovado, rejeitado, desembolsado, activo, liquidado, renegociado, abatido), classe_risco, finalidade, proposto_por, aprovado_por |
| `emprestimo_encargos` | emprestimo_id, tipo (abertura, seguro, selo, outro), valor, forma (deduzido/financiado) |
| `prestacoes` | emprestimo_id, numero, data_vencimento, capital, juros, encargos, total, pago_capital, pago_juros, pago_mora, estado |
| `aprovacoes` | emprestimo_id, nivel, decisor_id, decisao, motivo, data |
| `garantias` | id, emprestimo_id, tipo (hipoteca, penhor, veiculo, fianca, outro), descricao, valor_avaliado, titular, nr_registo_notarial, data_registo, estado (pendente, registada, libertada), data_libertacao |
| `garantia_documentos` | garantia_id, tipo (escritura, certidao_notarial, reconhecimento_assinatura, avaliacao, outro), ficheiro_url |
| `renegociacoes` | id, emprestimo_origem_id, emprestimo_novo_id, tipo, motivo, condicoes (jsonb), aprovado_por, data |

### 6.4 Pagamentos e cobrança

| Tabela | Campos principais |
|---|---|
| `pagamentos` | id (uuid do cliente), emprestimo_id, valor, data_transferencia, referencia_bancaria, banco_origem, comprovativo_url (obrigatório), estado (pendente, confirmado, rejeitado, estornado), registado_por, confirmado_por |
| `pagamento_alocacoes` | pagamento_id, prestacao_id, mora, juros, capital |
| `recibos` | pagamento_id, numero, pdf_url |
| `cobrancas` | emprestimo_id, tipo (lembrete, aviso, visita, acordo), canal, resultado, proxima_acao, data |
| `acordos_pagamento` | emprestimo_id, descricao, data_limite, estado |
| `mensagens` | destinatario, canal, conteudo, estado, fornecedor_ref |

### 6.5 Reclamações, suporte e Super Admin

| Tabela | Campos principais |
|---|---|
| `reclamacoes` | id, instituicao_id, reclamante (nome, identificacao, nacionalidade, endereco, contacto), conteudo, data_hora, canal, estado, prazo_resposta, prorrogada, resposta, causa |
| `tickets_suporte` | instituicao_id, assunto, estado, prioridade |
| `pagamentos_licenca` | instituicao_id/user_id, valor, comprovativo_url, estado |

---

## 7. Módulos funcionais (detalhe)

### 7.1 Autenticação e conta

- Login, recuperação de palavra-passe, alteração de palavra-passe.
- Registo de dispositivo no primeiro acesso (ecrã de "Registar este dispositivo").
- Ecrã "Os meus dispositivos" (ver, revogar o próprio, se permitido).
- Banner de trial/licença.

### 7.2 Clientes

- Cadastro com validação de NUIT/BI (formato), duplicados por BI/NUIT.
- Upload de documentos (BI, NUIT, declaração do bairro, registo criminal, prova de pertença dos bens) com validade e verificação.
- Lista de documentos obrigatórios que varia com o valor do empréstimo (registo criminal acima de limite configurável).
- Histórico de empréstimos, pagamentos e classificação.
- Referências pessoais.
- Pesquisa por nome, BI, NUIT, telefone.

### 7.3 Grupos solidários

- Criação de grupo com membros e representante.
- Documentos: acta de constituição, termo de responsabilidade solidária (modelo a validar por jurista **(confirmar)**).
- Empréstimo atribuído ao grupo com divisão por membro.
- Regra de responsabilidade solidária reflectida na cobrança (atraso de um membro afecta o grupo, configurável).

### 7.4 Produtos e simulador de crédito

Catálogo configurável pela instituição:

| Dimensão | Opções |
|---|---|
| Método de juro | Taxa fixa sobre capital inicial (flat); saldo devedor decrescente; prestação constante (Price) |
| Periodicidade | Semanal, quinzenal, mensal, pagamento único no vencimento |
| Mora | % sobre a prestação vencida; multa fixa; mista; com carência em dias |
| Encargos | Taxa de abertura, seguro, imposto de selo (cada um opcional; deduzido ou financiado) |
| Amortização antecipada | Permitida/penalização opcional |
| Limites | Valor mínimo/máximo, prazo mínimo/máximo, taxa mínima/máxima |

Simulador:

- Calcula plano de prestações, TAN e TAEG, total de encargos.
- Gera **FINC** em PDF para o cliente assinar.
- Mesmos cálculos reproduzidos em função SQL para garantir consistência.

### 7.5 Empréstimos e aprovação

Fluxo de estados: `pedido → em_analise → aprovado/rejeitado → desembolsado → activo → liquidado`.

- Oficial de crédito propõe; gestor aprova até limite X; administrador acima de X (limites configuráveis).
- Verificação automática de documentos obrigatórios e garantia exigida antes de submeter.
- Desembolso por transferência, com comprovativo anexo.
- Checagem de conformidade L1: o sistema não oferece produtos de garantia/aval a terceiros.

**Renegociação** (todas exigem aprovação e mantêm histórico):

| Tipo | Efeito |
|---|---|
| Prorrogação | Estende prazo da(s) prestação(ões) |
| Reescalonamento | Novo plano de prestações sobre o saldo |
| Reestruturação | Novo contrato ligado ao anterior (refinanciamento) |
| Perdão parcial | Redução de juros/mora, com motivo e aprovação |
| Abate ao activo | Passa a classe "perda" (alinhado com crédito tipo 5) |

### 7.6 Garantias

- Tipos: hipoteca (imóvel), penhor (bens móveis), veículo, fiança de terceiro, outro. Confirmar com jurista que registo é aplicável a cada tipo **(confirmar)**.
- Campos: descrição, valor avaliado, titular, nº do registo notarial, data, estado.
- Upload do processo: escritura, certidão notarial, reconhecimento de assinaturas, avaliação.
- Estados: pendente → registada → libertada (obrigatória na liquidação).
- Alerta se um empréstimo que exige garantia tentar desembolsar sem garantia registada.

### 7.7 Pagamentos

Fluxo:

1. Utilizador regista pagamento com **comprovativo obrigatório** (PDF/JPG/PNG), referência bancária, data e valor.
2. Estado `pendente`.
3. Caixa/Contabilista confirma contra o extracto bancário → `confirmado`.
4. Alocação automática: **mora → juros → capital** (ordem configurável) às prestações mais antigas.
5. Recibo em PDF numerado.
6. Estorno por novo movimento (nunca editar).
7. Detecção de duplicados por referência + valor + data.

### 7.8 Cobrança e classificação de risco

Job diário (`pg_cron`):

- marca prestações em atraso;
- calcula mora;
- actualiza classe de risco do empréstimo;
- gera tarefas de cobrança e alertas.

Classificação do empréstimo (defaults **configuráveis (confirmar)**):

| Classe | Dias de atraso (default) |
|---|---|
| 1 Normal | 0 |
| 2 Em observação | 1–30 |
| 3 Abaixo do padrão | 31–60 |
| 4 Duvidoso | 61–90 (e acima de 3 meses = tipo 4 confirmado) |
| 5 Perda | Abatido ao activo |

Provisão por classe: tabela configurável, **sem valores por defeito**.

Risco do cliente: pontuação por regras (taxa de pontualidade, atraso médio, nº de empréstimos activos, cobertura de garantia) → A/B/C/D.

Cobrança:

- Lembretes antes do vencimento e avisos após.
- Interface de SMS independente do fornecedor (adaptador), com envio manual por link WhatsApp como alternativa gratuita.
- Registo de contactos e acordos de pagamento.

### 7.9 Reclamações

- Livro de reclamações electrónico com campos obrigatórios (identificação do reclamante, instituição, conteúdo, data/hora, assinatura/confirmação).
- Prazo de 30 dias + prorrogação de 10 dias justificada; alertas de prazo.
- Resposta por escrito com os elementos mínimos.
- Arquivo mínimo de 5 anos.
- Relatório mensal (resumo e causas) para envio ao BM até dia 15.
- Perfil dedicado e autónomo.

### 7.10 Relatórios e dashboard

Dashboard (KPIs): carteira activa, desembolsos do mês, recebimentos, PAR 30/60/90, taxa de recuperação, clientes activos, empréstimos por estado.

Relatórios (PDF/Excel):

- Carteira por classe e por produto
- Mapa de atrasos
- Mapa de recebimentos
- Extracto do cliente
- Desembolsos
- Garantias (registadas/pendentes/libertadas)
- Reclamações (mensal)
- Auditoria
- Modelos para o BM: **solicitar ao BM o formato** **(confirmar)**

### 7.11 Configurações da instituição

- Dados da instituição e registo BM
- Produtos de crédito e encargos
- Limites de alçada, limiar de registo criminal e de garantia obrigatória
- Tabela de classificação e provisões
- Utilizadores, perfis e dispositivos
- Modelos de documentos e recibos

### 7.12 Super Admin

- Instituições: criar, suspender, ver estado de registo BM.
- Licenças e trials: estender, activar, suspender, ver avisos enviados.
- Dispositivos: libertar vagas a pedido.
- Pagamentos de licença (com comprovativo).
- Tickets de suporte.
- Métricas globais (instituições, utilizadores activos, receita).
- Rota separada, protegida pelo perfil `super_admin`.

---

## 8. Perfis e permissões

| Perfil | Descrição |
|---|---|
| `admin` | Administrador da instituição |
| `gestor` | Gestor de crédito |
| `oficial` | Oficial de crédito |
| `caixa` | Caixa/Tesouraria |
| `contabilista` | Contabilidade |
| `auditor` | Auditoria (só leitura) |
| `reclamacoes` | Responsável de reclamações |
| `super_admin` | Plataforma (fora das instituições) |

Matriz (C = criar, L = ler, E = editar, A = aprovar, — = sem acesso):

| Módulo | admin | gestor | oficial | caixa | contab. | auditor | reclam. |
|---|---|---|---|---|---|---|---|
| Clientes | C L E | L E | C L E | L | L | L | — |
| Documentos | C L E | L | C L E | L | L | L | — |
| Produtos/Config | C L E | L | L | — | L | L | — |
| Empréstimos (propor) | C L E | C L E | C L | L | L | L | — |
| Empréstimos (aprovar) | A | A (até limite) | — | — | — | — | — |
| Garantias | C L E | C L E | C L | L | L | L | — |
| Pagamentos (registar) | C L | C L | C L | C L | L | L | — |
| Pagamentos (confirmar) | A | — | — | A | A | — | — |
| Renegociação | A | A (até limite) | propor | — | — | L | — |
| Abate ao activo | A | — | — | — | A | L | — |
| Cobrança | C L E | C L E | C L E | L | L | L | — |
| Reclamações | L | — | — | — | — | L | C L E |
| Relatórios | L | L | L | L | L | L | L (só reclamações) |
| Utilizadores/Dispositivos | C L E | — | — | — | — | — | — |
| Auditoria | L | — | — | — | — | L | — |

A matriz é implementada em `papeis_permissoes` e verificada por `tem_permissao()` nas políticas RLS e no frontend.

---

## 9. Offline (PWA)

Princípios:

- PWA instalável (`vite-plugin-pwa`) com cache do shell da app.
- IndexedDB (Dexie) com cópia local dos dados necessários ao utilizador (clientes, empréstimos activos, prestações).
- **Outbox**: operações pendentes (criar cliente, registar pagamento, anexar comprovativo) ficam em fila e são enviadas quando há ligação.
- IDs `uuid` gerados no cliente + chave de idempotência para evitar duplicados.
- Anexos (comprovativos, documentos) guardados como blobs locais e enviados ao Storage na sincronização.

Regras por tipo de operação:

| Operação | Offline? |
|---|---|
| Consultar clientes/empréstimos | Sim (dados em cache) |
| Criar/editar clientes | Sim (fila) |
| Registar pagamento + comprovativo | Sim (fica "pendente de sincronização") |
| Simular crédito | Sim (cálculo local) |
| Aprovar empréstimo | Não (requer servidor) |
| Confirmar pagamento | Não |
| Renegociar / abater | Não |

Licença offline: tolerância configurável (sugestão 72 h) **(confirmar)**. Passado esse prazo sem validar online, a app pede ligação.

Conflitos: pagamentos e movimentos são append-only (sem conflito); edições de clientes seguem "última escrita vence" com registo em auditoria.

---

## 10. Interface: componentes React fornecidos

### 10.1 Landing (hero)

- Usar em `/` (página pública).
- Traduzir o texto para português; botão principal "Iniciar teste de 45 dias" (cria instituição + administrador); botões "Entrar" e "Pedir demonstração".
- Substituir `Button` e ícones inline pelos do shadcn e lucide-react.
- Mover `@import` da fonte e o `* { font-family }` para o CSS global.
- Substituir as imagens hotlinkadas (cdn.21st.dev) por capturas do Phakiti.
- O componente é só tema escuro (`bg-black`); decidir se a landing fica escura e a app clara/escura via tokens.

### 10.2 Dashboard (efferd-dashboard-2)

- O ficheiro fornecido só contém o invólucro e importa `./efferd-dashboard-2-utils/app-shell` e `./efferd-dashboard-2-utils/dashboard`, **que não foram fornecidos**. É preciso colá-los para reproduzir o layout.
- Dependências: `@radix-ui/react-separator`, `lucide-react`, `@radix-ui/react-dialog`, `class-variance-authority`, `@radix-ui/react-slot`, `@radix-ui/react-label`, `@radix-ui/react-tooltip`, `recharts`, `@radix-ui/react-collapsible`.
- Componentes shadcn necessários: separator, sheet, button, input, label, skeleton, tooltip, card, chart, collapsible.
- CSS: Tailwind 4 com `tw-animate-css` e tokens `--info`, `--success`, `--warning` (e variantes `-foreground`) no `index.css`.
- Pasta de destino: `src/components/ui/` (convenção do shadcn; necessária para os imports `@/components/ui/...`).
- Ligar os KPIs e gráficos a consultas reais (TanStack Query → Supabase), com `Skeleton` durante o carregamento.

---

## 11. Plano por fases com prompts para o Antigravity

### 11.0 Ficheiro de regras do projecto (`AGENTS.md`)

Conteúdo sugerido para colar na raiz:

```
Projecto: Phakiti — SaaS de microcrédito para Moçambique.
Idioma: UI e comentários em português (PT-MZ). Moeda MZN.
Stack: Vite, React, TypeScript, Tailwind 4, shadcn/ui, TanStack Query, Zod, Supabase.
Regras:
- Dinheiro com decimal.js; nunca number.
- UUID gerado no cliente para registos criados offline.
- Toda a tabela de negócio tem instituicao_id e RLS.
- Operações financeiras são append-only; correcções por estorno.
- Segredos só em Edge Functions.
- Um módulo por pasta em src/modules; componentes shadcn em src/components/ui.
- Cada fase termina com testes e uma demonstração funcional.
- Marcar com TODO(confirmar) tudo o que depende de validação legal.
```

### Fase 0 — Preparação

**Entrega:** projecto a correr, landing e shell do dashboard.

**Prompt:** "Cria um projecto Vite + React + TypeScript com Tailwind 4 e shadcn/ui. Configura alias `@`, cliente Supabase via variáveis de ambiente, React Router, TanStack Query e PWA base. Instala os componentes shadcn: separator, sheet, button, input, label, skeleton, tooltip, card, chart, collapsible. Adiciona ao `index.css` os tokens info/success/warning. Cria a landing em `/` e um layout de dashboard em `/app` com sidebar, usando os componentes fornecidos."

### Fase 1 — Base de dados, autenticação, licença, dispositivos

**Entrega:** login funcional, instituições isoladas, trial, limite de dispositivos.

**Prompt:** "Cria migrações Supabase para: instituicoes, perfis, papeis_permissoes, licencas, avisos_licenca, dispositivos e auditoria. Implementa as funções auth_instituicao_id, auth_perfil, tem_permissao, dispositivo_valido e licenca_activa, e RLS em todas as tabelas. Cria o Auth Hook que adiciona instituicao_id, perfil e device_id ao JWT. Cria a Edge Function registar_dispositivo (1 pc, 2 telemóveis, 1 tablet por utilizador). Cria o job pg_cron diário que gera os avisos de trial aos 30, 15, 5, 3 e 1 dias. Implementa no frontend o login, o registo de dispositivo e o banner de trial. Escreve testes que provem o isolamento entre instituições."

### Fase 2 — Clientes, documentos, grupos

**Prompt:** "Cria as tabelas clientes, cliente_documentos, cliente_referencias, grupos e grupo_membros com RLS. Implementa CRUD de clientes com validação Zod (BI, NUIT), upload de documentos para Storage privado por pasta de instituição, e a lista de documentos obrigatórios (registo criminal acima de limite configurável). Implementa grupos solidários com acta e termo de responsabilidade."

### Fase 3 — Produtos, simulador, empréstimos, aprovações, garantias

**Prompt:** "Cria produtos_credito, emprestimos, emprestimo_encargos, prestacoes, aprovacoes e garantias com RLS. Implementa em src/lib/amortizacao.ts os métodos flat, saldo devedor e Price com decimal.js e uma função SQL equivalente. Implementa o simulador com TAN/TAEG e a geração da FINC em PDF. Implementa o fluxo pedido → análise → aprovação por alçadas → desembolso, bloqueando o desembolso sem documentos e garantia registada quando exigidos. Implementa o módulo de garantias com upload do processo notarial."

### Fase 4 — Pagamentos e renegociação

**Prompt:** "Cria pagamentos, pagamento_alocacoes, recibos e renegociacoes. Implementa o registo de pagamento com comprovativo obrigatório, confirmação pelo caixa, alocação mora → juros → capital, estorno por novo movimento, detecção de duplicados e recibo PDF numerado. Implementa as renegociações (prorrogação, reescalonamento, reestruturação, perdão parcial, abate) com aprovação e histórico."

### Fase 5 — Cobrança e risco

**Prompt:** "Cria cobrancas, acordos_pagamento e mensagens. Implementa o job diário que marca atrasos, calcula mora, actualiza a classe de risco (limiares configuráveis) e gera tarefas de cobrança. Implementa o adaptador de SMS independente de fornecedor e o envio manual por link WhatsApp. Implementa a pontuação de risco do cliente."

### Fase 6 — Reclamações, relatórios, auditoria

**Prompt:** "Implementa o módulo de reclamações com campos obrigatórios, prazos de 30+10 dias, alertas, arquivo e relatório mensal. Implementa o dashboard com KPIs reais e os relatórios (carteira por classe, atrasos, recebimentos, extracto do cliente, desembolsos, garantias) com exportação PDF e Excel. Implementa a consulta de auditoria."

### Fase 7 — Offline

**Prompt:** "Implementa PWA offline com Dexie: cache de dados do utilizador, outbox para criar clientes e registar pagamentos, upload diferido de anexos, idempotência por uuid, indicador de estado de sincronização e tolerância offline da licença configurável."

### Fase 8 — Super Admin

**Prompt:** "Cria a área /superadmin protegida por perfil super_admin: instituições, licenças e trials, libertação de dispositivos, pagamentos de licença com comprovativo, tickets e métricas globais."

### Fase 9 — Testes e produção

**Prompt:** "Escreve testes de RLS para todas as tabelas, testes de cálculo financeiro (casos limite de arredondamento), testes e2e dos fluxos principais e checklist de segurança. Configura backups, domínio, variáveis de ambiente e deploy."

---

## 12. Testes e critérios de aceitação

| Área | Critério |
|---|---|
| Isolamento | Utilizador da instituição A não lê nem escreve dados da B (testado em todas as tabelas) |
| Dispositivos | O 2.º PC e o 3.º telemóvel são recusados; libertar vaga permite novo registo |
| Trial | Avisos gerados exactamente aos 30, 15, 5, 3 e 1 dias; bloqueio ao 46.º dia |
| Cálculo | Planos flat/saldo devedor/Price batem com cálculo de referência (centavo a centavo) |
| Pagamentos | Sem comprovativo não grava; duplicado é detectado; estorno repõe saldos |
| Garantias | Empréstimo que exige garantia não desembolsa sem garantia registada |
| Alçadas | Gestor não aprova acima do limite; a aprovação fica auditada |
| Reclamações | Alerta antes do prazo de 30 dias; prorrogação só com justificação |
| Offline | Pagamento registado offline sincroniza uma só vez, mesmo com reenvio |
| Auditoria | Toda a alteração tem utilizador, dispositivo, antes e depois |

---

## 13. Pendências e itens a confirmar

1. Percentagens oficiais de provisão e limiares intermédios de classificação (BM/auditor).
2. Modelo de relatórios exigido pelo BM a operadores de microcrédito.
3. Aplicabilidade do Aviso 9/2020 (reclamações) a operadores de microcrédito.
4. Aplicabilidade do juro de mora de 2% e do imposto de selo ao microcrédito.
5. Minutas jurídicas: contrato, garantias, grupo solidário, termo de responsabilidade.
6. Que garantias exigem registo notarial e/ou predial/mobiliário, e em que prazos.
7. Lei de protecção de dados pessoais e prazos de conservação de documentos.
8. Fornecedor de SMS e custos.
9. Limites de alçada, valor a partir do qual exigir registo criminal e garantia (definidos por cada instituição).
10. Comportamento após fim do trial (período de leitura/exportação) e tolerância offline da licença.
11. Ficheiros `app-shell` e `dashboard` do efferd-dashboard-2 (em falta) para reproduzir o layout.
12. Marca/identidade visual (cores, logótipo) do Phakiti para a landing e a app.
