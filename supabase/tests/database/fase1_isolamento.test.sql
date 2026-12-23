-- =============================================================================
-- Phakiti — Fase 1: testes de isolamento, dispositivos, trial e registo
-- Correr com: supabase test db
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(27);

-- -----------------------------------------------------------------------------
-- Dados de teste (como postgres, sem RLS)
-- -----------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin.a@teste.mz'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'oficial.a@teste.mz'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'admin.b@teste.mz'),
  ('cccccccc-0000-0000-0000-000000000001', 'novo@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('a0000000-0000-0000-0000-00000000000a', 'Instituição A', '100000001'),
  ('b0000000-0000-0000-0000-00000000000b', 'Instituição B', '100000002');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'Admin A', 'admin'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', 'Oficial A', 'oficial'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'Admin B', 'admin');

-- Dispositivos activos e sessões ligadas
insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('d0000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'pc', 'hash-a1', 'PC A', 'activo'),
  ('d0000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'pc', 'hash-b1', 'PC B', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('5e000000-0000-0000-0000-0000000000a1', 'd0000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('5e000000-0000-0000-0000-0000000000b1', 'd0000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000001');

-- 1-2. Licenças trial criadas automaticamente com 45 dias
select is(
  (select count(*) from public.licencas where instituicao_id = 'a0000000-0000-0000-0000-00000000000a'),
  2::bigint, 'Cada utilizador da instituição A tem licença trial');
select ok(
  (select bool_and(trial_fim between now() + interval '44 days' and now() + interval '46 days') from public.licencas
   where instituicao_id in ('a0000000-0000-0000-0000-00000000000a', 'b0000000-0000-0000-0000-00000000000b')),
  'Trial de 45 dias');

-- -----------------------------------------------------------------------------
-- Admin A (sessão ligada a dispositivo activo)
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e000000-0000-0000-0000-0000000000a1"}';

-- 3-10
select results_eq(
  'select id from public.instituicoes',
  $$values ('a0000000-0000-0000-0000-00000000000a'::uuid)$$,
  'Admin A só vê a instituição A');
select is((select count(*) from public.perfis), 2::bigint, 'Admin A vê os 2 perfis da sua instituição');
select is((select count(*) from public.perfis where instituicao_id = 'b0000000-0000-0000-0000-00000000000b'), 0::bigint, 'Admin A não vê perfis da B');
select is((select count(*) from public.licencas where instituicao_id = 'b0000000-0000-0000-0000-00000000000b'), 0::bigint, 'Admin A não vê licenças da B');
select is((select count(*) from public.dispositivos where instituicao_id = 'b0000000-0000-0000-0000-00000000000b'), 0::bigint, 'Admin A não vê dispositivos da B');
select is((select count(*) from public.sessoes_dispositivo), 1::bigint, 'Admin A só vê as suas sessões');
select ok((select count(*) from public.auditoria) > 0, 'Admin A lê a auditoria da A');
select is((select count(*) from public.auditoria where instituicao_id = 'b0000000-0000-0000-0000-00000000000b'), 0::bigint, 'Admin A não lê auditoria da B');

-- 11. Escrita noutra instituição: inserir perfil na B
select throws_ok(
  $$insert into public.perfis (user_id, instituicao_id, nome, papel)
    values ('cccccccc-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'Intruso', 'admin')$$,
  '42501', null, 'Admin A não cria perfis na B');

-- 12. Não se promove a super_admin
select throws_ok(
  $$insert into public.perfis (user_id, instituicao_id, nome, papel)
    values ('cccccccc-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'X', 'super_admin')$$,
  '42501', null, 'Admin A não cria super_admin');

-- Tentativas de alteração na B (RLS filtra: 0 linhas)
update public.instituicoes set nome = 'Alterada por A' where id = 'b0000000-0000-0000-0000-00000000000b';
update public.dispositivos set estado = 'revogado' where id = 'd0000000-0000-0000-0000-0000000000b1';

-- 13. Admin A não altera o estado da instituição (sem privilégio de coluna)
select throws_ok(
  $$update public.instituicoes set estado = 'suspensa' where id = 'a0000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'Admin não altera o estado da instituição');

-- 14. Sem dispositivo válido, o admin não edita a instituição
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e000000-0000-0000-0000-000000000999"}';
update public.instituicoes set nome = 'Sem dispositivo' where id = 'a0000000-0000-0000-0000-00000000000a';
select is((select count(*) from public.auditoria), 0::bigint, 'Sem dispositivo válido a auditoria fica inacessível');

-- -----------------------------------------------------------------------------
-- Oficial A (sem permissão utilizadores.ler)
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';

-- 15-16
select is((select count(*) from public.perfis), 1::bigint, 'Oficial só vê o próprio perfil');
select is((select count(*) from public.licencas), 1::bigint, 'Oficial só vê a própria licença');

-- -----------------------------------------------------------------------------
-- Admin B
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e000000-0000-0000-0000-0000000000b1"}';

-- 17-18
select results_eq(
  'select id from public.instituicoes',
  $$values ('b0000000-0000-0000-0000-00000000000b'::uuid)$$,
  'Admin B só vê a instituição B');
select is((select count(*) from public.perfis where instituicao_id = 'a0000000-0000-0000-0000-00000000000a'), 0::bigint, 'Admin B não vê perfis da A');

-- -----------------------------------------------------------------------------
-- Anónimo
-- -----------------------------------------------------------------------------
reset role;
set local role anon;
-- 19
select throws_ok('select * from public.instituicoes', '42501', null, 'Anónimo sem acesso às instituições');

reset role;

-- 20. As alterações de A sobre a B não tiveram efeito
select is(
  (select nome || '/' || (select estado::text from public.dispositivos where id = 'd0000000-0000-0000-0000-0000000000b1')
     from public.instituicoes where id = 'b0000000-0000-0000-0000-00000000000b'),
  'Instituição B/activo', 'Dados da B intactos após tentativas da A');

-- -----------------------------------------------------------------------------
-- Limite de dispositivos (1 PC, 2 telemóveis, 1 tablet)
-- -----------------------------------------------------------------------------
-- 21. Segundo PC recusado
select throws_ok(
  $$insert into public.dispositivos (user_id, instituicao_id, tipo, device_key_hash, nome, estado)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'pc', 'hash-a2', 'PC 2', 'activo')$$,
  'P0001', null, 'O 2.º PC é recusado');

insert into public.dispositivos (user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'telemovel', 'hash-t1', 'Tel 1', 'activo'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'telemovel', 'hash-t2', 'Tel 2', 'pendente');

-- 22. Terceiro telemóvel recusado (pendentes também ocupam vaga)
select throws_ok(
  $$insert into public.dispositivos (user_id, instituicao_id, tipo, device_key_hash, nome, estado)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'telemovel', 'hash-t3', 'Tel 3', 'activo')$$,
  'P0001', null, 'O 3.º telemóvel é recusado');

-- 23. Libertar a vaga (revogar) permite novo registo
update public.dispositivos set estado = 'revogado' where id = 'd0000000-0000-0000-0000-0000000000a1';
select lives_ok(
  $$insert into public.dispositivos (user_id, instituicao_id, tipo, device_key_hash, nome, estado)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'pc', 'hash-a3', 'PC novo', 'activo')$$,
  'Depois de revogar, um novo PC é aceite');

-- -----------------------------------------------------------------------------
-- Avisos de trial
-- -----------------------------------------------------------------------------
update public.licencas set trial_fim = now() + interval '30 days'
 where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.licencas set trial_fim = now() + interval '29 days'
 where user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
update public.licencas set trial_fim = now() - interval '1 hour'
 where user_id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- 24. Só a licença com 30 dias restantes gera aviso; repetir não duplica
select is(private.gerar_avisos_licenca() + private.gerar_avisos_licenca(), 1,
  'Aviso aos 30 dias gerado uma única vez (29 dias não gera)');

-- 25. Trial terminado fica expirado
select is((select estado::text from public.licencas where user_id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'expirada', 'Trial terminado passa a expirada');

-- -----------------------------------------------------------------------------
-- Registo de nova instituição
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}';
-- 26
select lives_ok(
  $$select public.concluir_registo_instituicao('Instituição C', '100000003', 'BM/123', '840000000', 'Maputo', 'Admin C')$$,
  'Novo utilizador cria a sua instituição (fica admin com trial)');

-- 27. Segundo registo do mesmo utilizador é recusado
select throws_ok(
  $$select public.concluir_registo_instituicao('Outra', '100000004', 'BM/124', null, null, 'Admin C')$$,
  'P0001', 'Este utilizador já pertence a uma instituição.', 'Utilizador não cria duas instituições');

select * from finish();
rollback;
