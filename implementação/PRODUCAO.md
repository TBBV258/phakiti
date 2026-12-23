# Phakiti — Guia de produção (Fase 9)

Como o Phakiti é testado, publicado e protegido, e o que falta fazer antes de abrir a clientes.
A lista de verificação de segurança está em [SEGURANCA.md](SEGURANCA.md).

## 1. Testes

| Tipo | Onde | Como correr | Quando corre sozinho |
|---|---|---|---|
| Unitários (cálculo, fila offline) | `src/**/*.test.ts` | `npm test` | em cada publicação |
| Navegador, páginas públicas (computador e telemóvel) | `e2e/publico.spec.ts` | `npx playwright test` | em cada publicação |
| Navegador, fluxos com sessão (só leitura) | `e2e/fluxos.spec.ts` | `E2E_EMAIL=… E2E_PALAVRA_PASSE=… npx playwright test fluxos` | não (precisa de conta de teste) |
| Base de dados (pgTAP) | `supabase/tests/database/*.test.sql` | `npm run test:db` (Supabase local) ou no SQL Editor | não |

- Os testes da base de dados criam dados e desfazem tudo no fim (`rollback`). Podem correr na
  produção pelo SQL Editor, mas nunca sem o `rollback;` final.
- `fase9_isolamento.test.sql` percorre **todas** as tabelas a partir do catálogo: uma tabela nova
  fica coberta sem mudar o teste.
- Os casos limite de arredondamento (`src/lib/amortizacao.limites.test.ts`) foram copiados da
  função `simular_emprestimo` da base de dados: se o cálculo mudar num lado, o teste falha.
- Os fluxos com sessão precisam de uma conta de **teste** (nunca de um cliente): o primeiro acesso
  regista o navegador como dispositivo «Teste automático (Playwright)».

## 2. Variáveis e segredos

| Nome | Onde | Para quê |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env.production` (no git) e `.env.local` | ligação pública ao Supabase (protegida por RLS) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Edge Function `registar_dispositivo` (automáticos no Supabase) | registo de dispositivos |
| `SUPABASE_DB_URL` | GitHub → Settings → Secrets → Actions | cópia de segurança (ligação *Session pooler*) |
| `BACKUP_PASSPHRASE` | GitHub → Settings → Secrets → Actions | cifra da cópia (guardar também fora do GitHub) |
| `PHAKITI_DOMINIO` | GitHub → Settings → Variables → Actions | domínio próprio (opcional) |

Nunca colocar a chave secreta (`sb_secret_…`/`service_role`) em ficheiros do frontend: o deploy
recusa-se a publicar se a encontrar em `.env.production`.

## 3. Publicação

Cada `push` para `main` corre `.github/workflows/pages.yml`:
testes unitários → testes no navegador → build → GitHub Pages.
Se um teste falhar, o site **não** é actualizado.

As migrações da base de dados não são aplicadas pelo deploy: aplicam-se no Supabase
(`supabase db push` ou pelo painel) e ficam em `supabase/migrations/` com a mesma versão.

## 4. Domínio próprio

1. Escolher o domínio (ex.: `app.<empresa>.co.mz`) — TODO(confirmar).
2. No fornecedor do domínio: registo `CNAME` de `app` para `tbbv258.github.io`.
3. GitHub → Settings → Pages → Custom domain: o domínio; activar *Enforce HTTPS* quando aparecer.
4. GitHub → Settings → Variables → Actions: `PHAKITI_DOMINIO` = o domínio (o site passa a ser
   publicado na raiz `/` em vez de `/phakiti/`). Publicar de novo (Actions → Run workflow).
5. Supabase → Authentication → URL Configuration: *Site URL* = `https://<domínio>` e
   acrescentar `https://<domínio>/**` às *Redirect URLs* (confirmação de email e recuperação de
   palavra-passe).
6. Opcional: trocar o endereço do logótipo nos modelos de email (`supabase/templates/*.html`).

Os testes no navegador continuam a usar `/phakiti/`; não é preciso mudá-los.

## 5. Cópias de segurança

**Situação actual:** o projecto está no plano gratuito do Supabase, que não tem cópias diárias
que se possam restaurar, e pausa projectos parados. Para produção, passar a um plano pago e
confirmar no painel (Database → Backups) que as cópias diárias aparecem.

Independentemente do plano, há uma cópia diária própria (`.github/workflows/copia-seguranca.yml`):

1. Exporta papéis, estrutura e dados com a CLI do Supabase.
2. **Testa o restauro**: cria uma base Supabase vazia no próprio GitHub, restaura a cópia e
   compara o número de linhas de cada tabela com a produção. Falha se faltar alguma coisa.
3. Cifra tudo (AES-256) com `BACKUP_PASSPHRASE` e guarda durante 30 dias nos artefactos do
   GitHub. O repositório é público: a cópia só sai cifrada.

Para activar: criar os segredos `SUPABASE_DB_URL` (Supabase → Connect → *Session pooler*, com a
palavra-passe da base de dados) e `BACKUP_PASSPHRASE`, e correr uma vez à mão
(Actions → Cópia de segurança → Run workflow).

**Restaurar** (num projecto Supabase novo ou de ensaio, nunca por cima da produção sem decidir):

```bash
gpg --decrypt phakiti-AAAAMMDD-HHMM.tar.gz.gpg | tar xzf -
psql "<ligação do projecto de destino>" --single-transaction -v ON_ERROR_STOP=1 \
  -f copia/roles.sql -f copia/schema.sql \
  -c 'SET session_replication_role = replica' -f copia/data.sql
```

Depois: voltar a criar a Edge Function `registar_dispositivo`, as tarefas `pg_cron` (já vêm na
estrutura), o *auth hook* (Authentication → Hooks → `public.custom_access_token_hook`) e apontar
`.env.production` para o novo projecto.

**Ainda não coberto:** os ficheiros do Storage (documentos e comprovativos). A cópia leva a lista
dos ficheiros, mas não o conteúdo. TODO(confirmar): onde guardar uma cópia dos ficheiros.

## 6. Antes de abrir a clientes

- [ ] Plano pago do Supabase e cópias diárias visíveis no painel.
- [ ] Segredos da cópia de segurança configurados e primeira cópia (com restauro) verde.
- [ ] Protecção contra palavras-passe vazadas ligada.
- [ ] Conta Super Admin criada (sem instituição).
- [ ] Domínio próprio (opcional) e URLs de autenticação actualizados.
- [ ] Conta de teste para os fluxos com sessão e uma execução verde.
- [ ] Itens `TODO(confirmar)` e pendências legais da secção 13 do plano.
