# Phakiti — Lista de verificação de segurança

Revista na Fase 9 (23/12/2026). ✅ feito e testado · ⚠️ feito com limitação · ❌ por fazer.
A coluna «Teste» diz onde a regra é verificada automaticamente.

## Dados e acesso

| | Regra | Teste |
|---|---|---|
| ✅ | RLS ligado em todas as tabelas | `fase9_isolamento` (lê o catálogo: tabelas novas ficam cobertas) |
| ✅ | Uma instituição não lê, não altera e não apaga dados de outra, em nenhuma tabela | `fase9_isolamento` |
| ✅ | Visitantes sem sessão (anon) sem acesso a tabelas nem a funções internas | `fase9_isolamento` |
| ✅ | Ficheiros (Storage) separados por instituição; comprovativos só de empréstimos activos | `fase9_isolamento`, `fase4_pagamentos` |
| ✅ | Cada pedido exige sessão num dispositivo activo (máx. 1 PC, 2 telemóveis, 1 tablet) | `fase1_isolamento`, `fase7_offline` |
| ✅ | Licença expirada: só leitura (excepto suporte) | `fase7_offline` |
| ✅ | Permissões por papel verificadas na base de dados, não só no ecrã | testes das fases 1–8 |
| ✅ | Registos financeiros só se acrescentam (prestações, pagamentos, alocações, aprovações, recibos) | `fase3_credito`, `fase4_pagamentos`, `fase9_isolamento` |
| ✅ | Aprovações só pela função `decidir_aprovacao` (alçada + decisor gravado); sem registos forjados | `fase3_credito` (corrigido na Fase 9) |
| ✅ | Estados do empréstimo só mudam pelo fluxo (aprovar, desembolsar, renegociar) | `fase3_credito` |
| ✅ | Auditoria de todas as alterações (utilizador, dispositivo, antes e depois) | `fase1_isolamento`, `correcoes_auditoria` |
| ✅ | Funções `SECURITY DEFINER` com `search_path` fixo | `fase9_isolamento` |
| ⚠️ | 29 funções `SECURITY DEFINER` expostas como RPC (aviso do Supabase). São intencionais: cada uma verifica a permissão e a instituição no início | testes das fases 3–8 |

## Segredos e site

| | Regra | Teste |
|---|---|---|
| ✅ | No frontend só a chave *publishable*; a chave secreta só na Edge Function | passo do deploy recusa `sb_secret_`/`service_role` em `.env.production` |
| ✅ | Política de segurança de conteúdo (CSP): só código do próprio site, ligações só ao Supabase | `e2e/publico.spec.ts` (falha se a CSP bloquear algo) |
| ⚠️ | O GitHub Pages não deixa definir cabeçalhos: sem `frame-ancestors`/`X-Frame-Options` (o site pode ser embebido noutra página) | — resolve-se com alojamento que permita cabeçalhos |
| ✅ | HTTPS obrigatório (GitHub Pages) | — |
| ⚠️ | Dependências: 0 críticas; 4 moderadas em `glob`/`minimatch` usadas só no build do PWA (sem versão corrigida a 23/12/2026; não chegam ao navegador) | `npm audit` |

## Contas

| | Regra | Teste |
|---|---|---|
| ❌ | Protecção contra palavras-passe vazadas (Supabase → Authentication → Password security) | aviso do Supabase |
| ❌ | Conta Super Admin dedicada (sem instituição), com palavra-passe forte | — |
| ❌ | Recomendado: autenticação de dois factores (MFA) para Super Admin e administradores | — |

## Continuidade

| | Regra | Teste |
|---|---|---|
| ⚠️ | Cópia diária cifrada com teste de restauro (`.github/workflows/copia-seguranca.yml`) — só corre depois de configurar os segredos | o próprio trabalho compara contagens |
| ❌ | Ficheiros do Storage (documentos, comprovativos) não entram na cópia da base de dados | — |
| ❌ | Plano gratuito do Supabase: sem cópias diárias próprias e o projecto é pausado por inactividade. Para produção, passar a um plano pago | — |

## Legal — TODO(confirmar)

- Lei de protecção de dados pessoais: prazos de conservação de documentos e dados de clientes.
- Onde podem ficar alojados os dados (o projecto está na região `ap-southeast-1`).
- Pendências da secção 13 do plano.
