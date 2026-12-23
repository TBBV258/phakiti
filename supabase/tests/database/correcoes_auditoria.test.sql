-- =============================================================================
-- Phakiti - Correcções da auditoria (23/12/2026)
-- Taxa por período, documentos verificados, pagamentos duplicados,
-- licença expirada, dispositivos e auditoria da Edge Function.
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(18);

insert into auth.users (id, email) values
  ('ac000000-0000-0000-0000-000000000001', 'correcoes.admin@teste.mz'),
  ('ac000000-0000-0000-0000-000000000002', 'correcoes.oficial@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('ac100000-0000-0000-0000-000000000001', 'Instituição Correcções', '400000099');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('ac000000-0000-0000-0000-000000000001', 'ac100000-0000-0000-0000-000000000001', 'Admin Correcções', 'admin'),
  ('ac000000-0000-0000-0000-000000000002', 'ac100000-0000-0000-0000-000000000001', 'Oficial Correcções', 'oficial');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('ac200000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001',
   'ac100000-0000-0000-0000-000000000001', 'pc', 'hash-c-admin', 'PC Admin', 'activo'),
  ('ac200000-0000-0000-0000-000000000002', 'ac000000-0000-0000-0000-000000000002',
   'ac100000-0000-0000-0000-000000000001', 'telemovel', 'hash-c-oficial', 'Telemóvel Oficial', 'activo'),
  ('ac200000-0000-0000-0000-000000000003', 'ac000000-0000-0000-0000-000000000002',
   'ac100000-0000-0000-0000-000000000001', 'pc', 'hash-c-oficial-2', 'PC novo do oficial', 'pendente'),
  ('ac200000-0000-0000-0000-000000000004', 'ac000000-0000-0000-0000-000000000002',
   'ac100000-0000-0000-0000-000000000001', 'tablet', 'hash-c-oficial-3', 'Tablet do oficial', 'pendente');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('ac300000-0000-0000-0000-000000000001', 'ac200000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001'),
  ('ac300000-0000-0000-0000-000000000002', 'ac200000-0000-0000-0000-000000000002', 'ac000000-0000-0000-0000-000000000002');

-- 1. Taxa por período ---------------------------------------------------------
select is(
  (public.simular_emprestimo(10000, 0.05, 13, 'flat', 'semanal') ->> 'total_juros')::numeric,
  1500.00::numeric,
  '13 prestações semanais a 5%/mês cobram 3 meses de juros (não 13)');
select is(
  (public.simular_emprestimo(10000, 0.05, 6, 'flat', 'mensal') ->> 'total_juros')::numeric,
  3000.00::numeric,
  'Plano mensal mantém a taxa mensal');
select is(
  (public.simular_emprestimo(10000, 0.05, 13, 'flat', 'semanal') ->> 'taeg_aproximada')::numeric,
  60.00::numeric,
  'TAEG aproximada usa a duração real em meses');

-- 2. Documentos verificados antes do desembolso --------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"ac300000-0000-0000-0000-000000000001"}';

insert into public.clientes (id, nome, bi_numero, telefone) values
  ('ac400000-0000-0000-0000-000000000001', 'Cliente Correcções', '410100999999C', '+258841230000');

insert into public.cliente_documentos
  (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes)
values
  ('ac410000-0000-0000-0000-000000000001', 'ac400000-0000-0000-0000-000000000001', 'bi',
   'ac100000-0000-0000-0000-000000000001/clientes/ac400000-0000-0000-0000-000000000001/bi.pdf', 'bi.pdf', 'application/pdf', 100),
  ('ac410000-0000-0000-0000-000000000002', 'ac400000-0000-0000-0000-000000000001', 'nuit',
   'ac100000-0000-0000-0000-000000000001/clientes/ac400000-0000-0000-0000-000000000001/nuit.pdf', 'nuit.pdf', 'application/pdf', 100),
  ('ac410000-0000-0000-0000-000000000003', 'ac400000-0000-0000-0000-000000000001', 'declaracao_bairro',
   'ac100000-0000-0000-0000-000000000001/clientes/ac400000-0000-0000-0000-000000000001/bairro.pdf', 'bairro.pdf', 'application/pdf', 100);

insert into public.emprestimos
  (id, cliente_id, produto_id, valor_principal, taxa_mensal, metodo_amortizacao,
   periodicidade, prazo_prestacoes, data_primeiro_vencimento, finalidade)
values (
  'ac600000-0000-0000-0000-000000000001', 'ac400000-0000-0000-0000-000000000001',
  (select id from public.produtos_credito
   where instituicao_id = 'ac100000-0000-0000-0000-000000000001' and codigo = 'MICRO'),
  1000, 0.05, 'flat', 'mensal', 2, current_date + 30, 'Teste das correcções');

select is(
  (select count(*)::int from public.documentos_cliente_em_falta('ac400000-0000-0000-0000-000000000001')
   where motivo = 'Carregado, mas ainda não verificado'),
  3,
  'Documentos carregados mas por verificar contam como em falta');

select lives_ok(
  $$select public.decidir_aprovacao('ac600000-0000-0000-0000-000000000001', 'aprovado', 'Aprovado no teste')$$,
  'Pedido aprovado');
select throws_like(
  $$select public.desembolsar_emprestimo('ac600000-0000-0000-0000-000000000001')$$,
  'Desembolso bloqueado%',
  'Desembolso recusado com documentos por verificar');

update public.cliente_documentos set verificado_em = now()
where cliente_id = 'ac400000-0000-0000-0000-000000000001';

select lives_ok(
  $$select public.desembolsar_emprestimo('ac600000-0000-0000-0000-000000000001')$$,
  'Desembolso aceite depois de verificar os documentos');

-- 3. Pagamentos duplicados ------------------------------------------------------
reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata)
select 'documentos',
       'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/' || f,
       'ac000000-0000-0000-0000-000000000001', '{"mimetype":"application/pdf","size":100}'::jsonb
from unnest(array['c1.pdf', 'c2.pdf', 'c3.pdf']) f;

set local role authenticated;
set local request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"ac300000-0000-0000-0000-000000000001"}';

select lives_ok(
  $$select public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 100, current_date,
      'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c1.pdf',
      'c1.pdf', 'TRX-C1', 'idem-c1')$$,
  'Primeiro pagamento registado');
select throws_ok(
  $$select public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 100, current_date,
      'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c1.pdf',
      'c1.pdf', null, 'idem-c1-outra')$$,
  'P0001', 'Este comprovativo já foi usado noutro pagamento.',
  'Recusa o mesmo comprovativo com outra chave');
select throws_like(
  $$select public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 250, current_date,
      'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c2.pdf',
      'c2.pdf', ' trx-c1 ', 'idem-c2')$$,
  'Já existe um pagamento com a referência%',
  'Recusa a mesma referência (sem distinguir maiúsculas)');
select throws_ok(
  $$select public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 100, current_date,
      'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c2.pdf',
      'c2.pdf', null, 'idem-c2')$$,
  'PH001', null,
  'Mesmo empréstimo, valor e data pede confirmação');
select lives_ok(
  $$select public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 100, current_date,
      'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c2.pdf',
      'c2.pdf', null, 'idem-c2', true)$$,
  'Com confirmação explícita o pagamento é registado');
select is(
  public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 100, current_date,
    'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c1.pdf',
    'c1.pdf', 'TRX-C1', 'idem-c1'),
  (select id from public.pagamentos where chave_idempotencia = 'idem-c1'),
  'Reenvio da fila offline (mesma chave) devolve o pagamento existente');

-- 4. Licença expirada -----------------------------------------------------------
reset role;
update public.licencas set trial_fim = now() - interval '1 day'
where user_id = 'ac000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"ac300000-0000-0000-0000-000000000001"}';

select throws_like(
  $$select public.registar_pagamento('ac600000-0000-0000-0000-000000000001', 50, current_date,
      'ac100000-0000-0000-0000-000000000001/pagamentos/ac600000-0000-0000-0000-000000000001/c3.pdf',
      'c3.pdf', null, 'idem-c3')$$,
  'A licença expirou%',
  'Com a licença expirada a mensagem explica a causa');

reset role;
update public.licencas set trial_fim = now() + interval '30 days'
where user_id = 'ac000000-0000-0000-0000-000000000001';

-- 5. Dispositivos ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"ac300000-0000-0000-0000-000000000002"}';

select throws_ok(
  $$update public.dispositivos set estado = 'activo' where id = 'ac200000-0000-0000-0000-000000000003'$$,
  '42501', null,
  'Oficial não consegue activar o próprio dispositivo pendente');
select lives_ok(
  $$update public.dispositivos set estado = 'revogado' where id = 'ac200000-0000-0000-0000-000000000003'$$,
  'Oficial pode revogar o próprio dispositivo');

set local request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"ac300000-0000-0000-0000-000000000001"}';
update public.dispositivos set estado = 'activo' where id = 'ac200000-0000-0000-0000-000000000004';
select is(
  (select estado::text from public.dispositivos where id = 'ac200000-0000-0000-0000-000000000004'),
  'activo',
  'Administrador continua a poder activar dispositivos');

-- 6. Auditoria de registos feitos com a chave de serviço -------------------------
reset role;
set local request.jwt.claims = '{"role":"service_role"}';
insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('ac200000-0000-0000-0000-000000000005', 'ac000000-0000-0000-0000-000000000001',
   'ac100000-0000-0000-0000-000000000001', 'telemovel', 'hash-c-servico', 'Registado pela Edge Function', 'pendente');
select is(
  (select user_id from public.auditoria
   where tabela = 'dispositivos' and registo_id = 'ac200000-0000-0000-0000-000000000005' and accao = 'insert'),
  'ac000000-0000-0000-0000-000000000001'::uuid,
  'Registo da Edge Function fica auditado com o dono do dispositivo');

select * from finish();
rollback;
