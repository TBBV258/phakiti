-- =============================================================================
-- Phakiti - Fase 7: contrato da base de dados com a fila offline
-- A fila (src/offline/fila.ts) reenvia operações com o mesmo uuid; trata
-- "chave primária repetida" como sucesso e qualquer outra recusa como erro.
-- A lógica da fila tem testes unitários próprios (npm test).
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(9);

insert into auth.users (id, email) values ('a7000000-0000-0000-0000-000000000001', 'offline.admin@teste.mz');
insert into public.instituicoes (id, nome, nuit) values ('a7100000-0000-0000-0000-000000000001', 'Instituição Offline', '700000001');
insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('a7000000-0000-0000-0000-000000000001', 'a7100000-0000-0000-0000-000000000001', 'Admin Offline', 'admin');
insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('a7200000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'a7100000-0000-0000-0000-000000000001', 'telemovel', 'h7-1', 'Telemóvel', 'activo');
insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('a7300000-0000-0000-0000-000000000001', 'a7200000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a7300000-0000-0000-0000-000000000001"}';

-- Reenvio de um cliente criado sem ligação ----------------------------------------------
select lives_ok(
  $$insert into public.clientes (id, nome, bi_numero, telefone)
    values ('a7400000-0000-0000-0000-000000000001', 'Cliente Offline', '710100123456A', '+258841230007')$$,
  'Cliente criado com uuid gerado no dispositivo');
select throws_ok(
  $$insert into public.clientes (id, nome, bi_numero, telefone)
    values ('a7400000-0000-0000-0000-000000000001', 'Cliente Offline', '710100123456A', '+258841230007')$$,
  '23505', 'duplicate key value violates unique constraint "clientes_pkey"',
  'Reenvio do mesmo cliente: a fila reconhece clientes_pkey e dá a operação como feita');
select throws_ok(
  $$insert into public.clientes (id, nome, bi_numero, telefone)
    values ('a7400000-0000-0000-0000-000000000002', 'Outro Cliente', '710100123456A', '+258841230008')$$,
  '23505', 'duplicate key value violates unique constraint "clientes_bi_uk"',
  'Outro cliente com o mesmo BI é recusa verdadeira (não é confundido com reenvio)');
select is((select count(*)::int from public.clientes), 1, 'O reenvio não duplicou o cliente');

-- Reenvio de um documento -------------------------------------------------------------------
insert into public.cliente_documentos (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes) values
  ('a7500000-0000-0000-0000-000000000001', 'a7400000-0000-0000-0000-000000000001', 'bi',
   'a7100000-0000-0000-0000-000000000001/clientes/a7400000-0000-0000-0000-000000000001/bi.pdf', 'bi.pdf', 'application/pdf', 100);
select throws_ok(
  $$insert into public.cliente_documentos (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes) values
    ('a7500000-0000-0000-0000-000000000001', 'a7400000-0000-0000-0000-000000000001', 'bi',
     'a7100000-0000-0000-0000-000000000001/clientes/a7400000-0000-0000-0000-000000000001/bi-2.pdf', 'bi.pdf', 'application/pdf', 100)$$,
  '23505', 'duplicate key value violates unique constraint "cliente_documentos_pkey"',
  'Reenvio do mesmo documento: a fila reconhece cliente_documentos_pkey');

-- Licença expirada: a cópia local continua útil, mas o servidor recusa escritas ------------
reset role;
update public.licencas set trial_fim = now() - interval '1 hour' where user_id = 'a7000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a7300000-0000-0000-0000-000000000001"}';
select is((select count(*)::int from public.clientes), 1, 'Com a licença expirada continua a ler os clientes');
select throws_ok(
  $$insert into public.clientes (id, nome, bi_numero, telefone)
    values ('a7400000-0000-0000-0000-000000000003', 'Cliente Novo', '710100765432B', '+258841230009')$$,
  '42501', null,
  'Com a licença expirada a operação pendente é recusada (fica com erro na fila)');
select lives_ok(
  $$select public.abrir_ticket(gen_random_uuid(), 'Licença expirou', 'licenca', 'alta', 'Precisamos de renovar a licença hoje.')$$,
  'Com a licença expirada ainda pode pedir suporte');

-- Dispositivo revogado: deixa de escrever mesmo com licença válida ------------------------------
reset role;
update public.licencas set trial_fim = now() + interval '30 days' where user_id = 'a7000000-0000-0000-0000-000000000001';
update public.dispositivos set estado = 'revogado' where id = 'a7200000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a7300000-0000-0000-0000-000000000001"}';
select throws_ok(
  $$insert into public.clientes (id, nome, bi_numero, telefone)
    values ('a7400000-0000-0000-0000-000000000004', 'Cliente Novo', '710100765432B', '+258841230009')$$,
  '42501', null,
  'Dispositivo revogado: a fila não consegue enviar');

select * from finish();
rollback;
