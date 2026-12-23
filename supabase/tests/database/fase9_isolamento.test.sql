-- Fase 9: isolamento entre instituições em TODAS as tabelas.
--
-- Cria uma instituição de teste (X) e verifica, tabela a tabela, que o administrador de X
-- não lê, não altera e não apaga nada das outras instituições que existem na base.
-- As tabelas são lidas do catálogo: uma tabela nova fica coberta sem mudar este teste.
-- Corre numa transacção desfeita no fim (rollback): não grava nada.

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(15);

-- Instituição de teste X -----------------------------------------------------------------
insert into auth.users (id, email) values ('99000000-0000-0000-0000-000000000001', 'iso.admin@teste.mz');
insert into public.instituicoes (id, nome, nuit) values ('99100000-0000-0000-0000-000000000001', 'Instituição Isolamento', '999000001');
insert into public.perfis (user_id, instituicao_id, nome, papel)
values ('99000000-0000-0000-0000-000000000001', '99100000-0000-0000-0000-000000000001', 'Admin X', 'admin');
insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado)
values ('99200000-0000-0000-0000-000000000001', '99000000-0000-0000-0000-000000000001',
        '99100000-0000-0000-0000-000000000001', 'pc', 'h9-iso', 'PC X', 'activo');
insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id)
values ('99300000-0000-0000-0000-000000000001', '99200000-0000-0000-0000-000000000001', '99000000-0000-0000-0000-000000000001');

-- Tabelas de negócio (com instituicao_id) e uma outra instituição real para os ataques
create temp table alvo as
select c.relname::text as tabela
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'instituicao_id' and not a.attisdropped);
grant select on alvo to authenticated;

create temp table outra as
select id from public.instituicoes where id <> '99100000-0000-0000-0000-000000000001' order by criado_em limit 1;
grant select on outra to authenticated;

create temp table res (teste text, valor text);
grant all on res to authenticated;

-- Regras do catálogo -----------------------------------------------------------------------
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  null::text[],
  'Todas as tabelas têm RLS ligado');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')
     and (has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT')
       or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE'))),
  null::text[],
  'Visitantes sem sessão (anon) não têm acesso a nenhuma tabela');

select is(
  (select array_agg(tablename || ': ' || policyname order by tablename) from pg_policies
   where schemaname = 'public' and roles <> '{authenticated}'
     -- o hook de autenticação do Supabase lê perfis e dispositivos para pôr dados no JWT
     and not (roles = '{supabase_auth_admin}' and policyname like '%auth hook')),
  null::text[],
  'Políticas só para utilizadores autenticados (e o hook de autenticação)');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and (has_table_privilege('authenticated', c.oid, 'TRUNCATE') or has_table_privilege('authenticated', c.oid, 'TRIGGER'))),
  null::text[],
  'Utilizadores não podem esvaziar tabelas nem criar gatilhos');

select is(
  (select array_agg(n.nspname || '.' || p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  null::text[],
  'Funções SECURITY DEFINER têm search_path fixo');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  null::text[],
  'anon não executa nenhuma função interna');

select ok(
  (select count(*) from alvo) >= 30 and (select count(*) from outra) = 1,
  'Há tabelas de negócio e outra instituição real para testar');

-- Como administrador de X ------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"99000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"99300000-0000-0000-0000-000000000001"}';

do $$
declare
  t text;
  n bigint;
  vistos text[] := '{}';
  alterados text[] := '{}';
  apagados text[] := '{}';
begin
  for t in select tabela from pg_temp.alvo order by tabela loop
    -- leitura
    execute format('select count(*) from public.%I where instituicao_id is distinct from %L', t, '99100000-0000-0000-0000-000000000001') into n;
    if n > 0 then vistos := vistos || (t || '=' || n); end if;

    -- alteração (sem permissão ou 0 linhas = isolado)
    begin
      execute format('update public.%I set instituicao_id = instituicao_id where instituicao_id is distinct from %L', t, '99100000-0000-0000-0000-000000000001');
      get diagnostics n = row_count;
      if n > 0 then alterados := alterados || (t || '=' || n); end if;
    exception when insufficient_privilege or raise_exception or check_violation then null;
    end;

    -- apagar
    begin
      execute format('delete from public.%I where instituicao_id is distinct from %L', t, '99100000-0000-0000-0000-000000000001');
      get diagnostics n = row_count;
      if n > 0 then apagados := apagados || (t || '=' || n); end if;
    exception when insufficient_privilege or raise_exception or foreign_key_violation then null;
    end;
  end loop;

  insert into pg_temp.res values
    ('vistos', array_to_string(vistos, ', ')),
    ('alterados', array_to_string(alterados, ', ')),
    ('apagados', array_to_string(apagados, ', '));
end $$;

select is((select valor from pg_temp.res where teste = 'vistos'), '', 'Não lê dados de outras instituições em nenhuma tabela');
select is((select valor from pg_temp.res where teste = 'alterados'), '', 'Não altera dados de outras instituições em nenhuma tabela');
select is((select valor from pg_temp.res where teste = 'apagados'), '', 'Não apaga dados de outras instituições em nenhuma tabela');

select is((select count(*)::int from public.instituicoes where id <> '99100000-0000-0000-0000-000000000001'), 0,
  'Só vê a própria instituição');
select is((select count(*)::int from public.sessoes_dispositivo where user_id <> '99000000-0000-0000-0000-000000000001'), 0,
  'Só vê as próprias sessões');
select is((select count(*)::int from storage.objects where bucket_id = 'documentos'
           and name not like '99100000-0000-0000-0000-000000000001/%'), 0,
  'Não vê ficheiros de outras instituições');

select throws_ok(
  format($$insert into public.clientes (id, instituicao_id, nome, bi_numero, telefone)
           values (gen_random_uuid(), %L, 'Intruso', '110100999999A', '+258849999999')$$, (select id from pg_temp.outra)),
  '42501', null,
  'Não cria clientes noutra instituição');

select throws_ok(
  format($$insert into public.grupos (id, instituicao_id, nome) values (gen_random_uuid(), %L, 'Grupo intruso')$$,
         (select id from pg_temp.outra)),
  '42501', null,
  'Não cria grupos noutra instituição');

select * from finish();
reset role;
rollback;
