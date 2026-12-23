-- =============================================================================
-- Phakiti — Fase 2: clientes, documentos, referências e grupos
-- Correr com: supabase test db
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(26);

-- -----------------------------------------------------------------------------
-- Dados de teste (como postgres, sem RLS)
-- -----------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin.a@teste.mz'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'caixa.a@teste.mz'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'admin.b@teste.mz');

insert into public.instituicoes (id, nome, nuit, configuracoes) values
  ('a0000000-0000-0000-0000-00000000000a', 'Instituição A', '100000001', '{"limite_registo_criminal": "50000.00", "grupo_min_membros": 2}'),
  ('b0000000-0000-0000-0000-00000000000b', 'Instituição B', '100000002', '{}');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'Admin A', 'admin'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', 'Caixa A', 'caixa'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'Admin B', 'admin');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('d0000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'pc', 'hash-a1', 'PC A', 'activo'),
  ('d0000000-0000-0000-0000-0000000000a3', 'aaaaaaaa-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', 'pc', 'hash-a3', 'PC Caixa', 'activo'),
  ('d0000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'pc', 'hash-b1', 'PC B', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('5e000000-0000-0000-0000-0000000000a1', 'd0000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('5e000000-0000-0000-0000-0000000000a3', 'd0000000-0000-0000-0000-0000000000a3', 'aaaaaaaa-0000-0000-0000-000000000003'),
  ('5e000000-0000-0000-0000-0000000000b1', 'd0000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000001');

-- -----------------------------------------------------------------------------
-- Admin A
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e000000-0000-0000-0000-0000000000a1"}';

-- 1. Cria cliente (instituicao_id vem do perfil, não do pedido)
select lives_ok(
  $$insert into public.clientes (id, nome, bi_numero, nuit, telefone)
    values ('c1000000-0000-0000-0000-000000000001', 'Maria Teste', '110100123456A', '123456789', '+258841234567')$$,
  'Admin A cria cliente');
select is(
  (select instituicao_id from public.clientes where id = 'c1000000-0000-0000-0000-000000000001'),
  'a0000000-0000-0000-0000-00000000000a'::uuid, 'Cliente fica na instituição do utilizador');

-- 3-5. Validações e duplicados
select throws_ok(
  $$insert into public.clientes (nome, bi_numero, telefone) values ('Outra', '110100123456A', '+258841234568')$$,
  '23505', null, 'BI duplicado na mesma instituição é recusado');
select throws_ok(
  $$insert into public.clientes (nome, bi_numero, telefone) values ('BI mau', '12345', '+258841234569')$$,
  '23514', null, 'BI com formato inválido é recusado');
select throws_ok(
  $$insert into public.clientes (nome, bi_numero, nuit, telefone) values ('NUIT mau', '110100123456B', '12', '+258841234569')$$,
  '23514', null, 'NUIT com formato inválido é recusado');

-- 6. Não escolhe a instituição (coluna sem privilégio de insert)
select throws_ok(
  $$insert into public.clientes (nome, bi_numero, telefone, instituicao_id)
    values ('Intruso', '110100123456C', '+258841234560', 'b0000000-0000-0000-0000-00000000000b')$$,
  '42501', null, 'Não é possível indicar outra instituição');

-- 7-8. Documentos obrigatórios em falta (base: bi, nuit, declaracao_bairro; +registo criminal acima do limite)
select is((select count(*) from public.documentos_cliente_em_falta('c1000000-0000-0000-0000-000000000001', null)), 3::bigint,
  '3 documentos obrigatórios em falta');
select ok(exists(select 1 from public.documentos_cliente_em_falta('c1000000-0000-0000-0000-000000000001', 60000)
                 where tipo = 'registo_criminal'),
  'Registo criminal exigido acima do limite');

-- 9-10. Documento: caminho tem de estar na pasta da instituição/cliente; verificação carimbada pelo servidor
select throws_ok(
  $$insert into public.cliente_documentos (cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes)
    values ('c1000000-0000-0000-0000-000000000001', 'bi', 'b0000000-0000-0000-0000-00000000000b/clientes/x/bi.pdf', 'bi.pdf', 'application/pdf', 100)$$,
  '23514', null, 'Documento fora da pasta da instituição é recusado');
insert into public.cliente_documentos (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes, validade)
  values ('dc000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'bi',
          'a0000000-0000-0000-0000-00000000000a/clientes/c1000000-0000-0000-0000-000000000001/bi.pdf',
          'bi.pdf', 'application/pdf', 100, current_date + 365);
update public.cliente_documentos set verificado_em = '2000-01-01' where id = 'dc000000-0000-0000-0000-000000000001';
select ok(
  (select verificado_por = 'aaaaaaaa-0000-0000-0000-000000000001' and verificado_em > now() - interval '1 minute'
     from public.cliente_documentos where id = 'dc000000-0000-0000-0000-000000000001'),
  'Verificação carimbada com o utilizador e a hora do servidor');

-- 11. Documento verificado não se apaga
delete from public.cliente_documentos where id = 'dc000000-0000-0000-0000-000000000001';
select is((select count(*) from public.cliente_documentos), 1::bigint, 'Documento verificado não pode ser apagado');

-- 12. Grupo e membros
insert into public.clientes (id, nome, bi_numero, telefone) values
  ('c1000000-0000-0000-0000-000000000002', 'João Teste', '110100123456D', '+258821234567');
insert into public.grupos (id, nome) values ('91000000-0000-0000-0000-000000000001', 'Grupo Esperança');
insert into public.grupo_membros (grupo_id, cliente_id, papel) values
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'representante');
select throws_ok(
  $$insert into public.grupo_membros (grupo_id, cliente_id, papel)
    values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'representante')$$,
  '23505', null, 'Só um representante por grupo');

-- 13. Activar sem trâmites falha
insert into public.grupo_membros (grupo_id, cliente_id) values
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002');
select throws_ok(
  $$update public.grupos set estado = 'activo' where id = '91000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'Grupo sem acta/termo verificados não activa');

-- 14. Com acta e termo verificados activa
insert into public.grupo_documentos (id, grupo_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes) values
  ('9d000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000001', 'acta_constituicao',
   'a0000000-0000-0000-0000-00000000000a/grupos/91000000-0000-0000-0000-000000000001/acta.pdf', 'acta.pdf', 'application/pdf', 100),
  ('9d000000-0000-0000-0000-000000000002', '91000000-0000-0000-0000-000000000001', 'termo_solidario',
   'a0000000-0000-0000-0000-00000000000a/grupos/91000000-0000-0000-0000-000000000001/termo.pdf', 'termo.pdf', 'application/pdf', 100);
update public.grupo_documentos set verificado_em = now() where grupo_id = '91000000-0000-0000-0000-000000000001';
select lives_ok(
  $$update public.grupos set estado = 'activo' where id = '91000000-0000-0000-0000-000000000001'$$,
  'Grupo com trâmites cumpridos activa');

-- 15. Cliente bloqueado não entra em grupos
insert into public.clientes (id, nome, bi_numero, telefone, estado) values
  ('c1000000-0000-0000-0000-000000000003', 'Bloqueado', '110100123456E', '+258831234567', 'bloqueado');
select throws_ok(
  $$insert into public.grupo_membros (grupo_id, cliente_id) values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003')$$,
  'P0001', null, 'Cliente bloqueado não entra em grupos');

-- 16. Auditoria regista alterações aos clientes com utilizador e dispositivo
select ok(
  (select count(*) > 0 from public.auditoria
    where tabela = 'clientes' and user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
      and device_id = 'd0000000-0000-0000-0000-0000000000a1'),
  'Auditoria com utilizador e dispositivo');

-- -----------------------------------------------------------------------------
-- Caixa A: lê, não cria
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","role":"authenticated","session_id":"5e000000-0000-0000-0000-0000000000a3"}';

-- 17-18
select is((select count(*) from public.clientes), 3::bigint, 'Caixa lê os clientes da instituição');
select throws_ok(
  $$insert into public.clientes (nome, bi_numero, telefone) values ('Pelo caixa', '110100123456F', '+258841234561')$$,
  '42501', null, 'Caixa não cria clientes');

-- 19. Sem dispositivo válido não lê nada
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","role":"authenticated","session_id":"5e000000-0000-0000-0000-0000000000ff"}';
select is((select count(*) from public.clientes), 0::bigint, 'Sem dispositivo válido não há acesso a clientes');

-- -----------------------------------------------------------------------------
-- Admin B: isolamento
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e000000-0000-0000-0000-0000000000b1"}';

-- 20-24
select is((select count(*) from public.clientes), 0::bigint, 'Admin B não vê clientes da A');
select is((select count(*) from public.cliente_documentos), 0::bigint, 'Admin B não vê documentos da A');
select is((select count(*) from public.grupos), 0::bigint, 'Admin B não vê grupos da A');
select is((select count(*) from public.grupo_membros), 0::bigint, 'Admin B não vê membros da A');
select throws_ok(
  $$insert into public.grupo_membros (grupo_id, cliente_id) values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002')$$,
  null, null, 'Admin B não mete clientes da A em grupos');

-- 25. Mesmo BI pode existir noutra instituição
select lives_ok(
  $$insert into public.clientes (nome, bi_numero, telefone) values ('Maria na B', '110100123456A', '+258841234567')$$,
  'O mesmo BI pode existir noutra instituição');

-- 26. Alterações da B aos dados da A não têm efeito
update public.clientes set nome = 'Alterado por B' where id = 'c1000000-0000-0000-0000-000000000001';
reset role;
select is((select nome from public.clientes where id = 'c1000000-0000-0000-0000-000000000001'), 'Maria Teste',
  'Cliente da A não foi alterado pela B');

select * from finish();
rollback;
