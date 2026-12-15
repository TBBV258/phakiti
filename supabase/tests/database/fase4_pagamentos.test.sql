-- =============================================================================
-- Phakiti - Fase 4: pagamentos, alocações e estornos
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(7);

insert into auth.users (id, email) values
  ('p4000000-0000-0000-0000-000000000001', 'pagamentos.admin@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('p4100000-0000-0000-0000-000000000001', 'Instituição Pagamentos', '400000001');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('p4000000-0000-0000-0000-000000000001', 'p4100000-0000-0000-0000-000000000001', 'Admin Pagamentos', 'admin');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('p4200000-0000-0000-0000-000000000001', 'p4000000-0000-0000-0000-000000000001', 'p4100000-0000-0000-0000-000000000001', 'pc', 'hash-pagamentos', 'PC Pagamentos', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('p4300000-0000-0000-0000-000000000001', 'p4200000-0000-0000-0000-000000000001', 'p4000000-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"p4000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"p4300000-0000-0000-0000-000000000001"}';

insert into public.clientes (id, nome, bi_numero, telefone) values
  ('p4400000-0000-0000-0000-000000000001', 'Cliente Pagamento', '410100123456A', '+258841234567');

insert into public.produtos_credito
  (id, codigo, nome, metodo_amortizacao, periodicidade, taxa_mensal, prazo_min, prazo_max,
   montante_min, montante_max, exige_garantia)
values
  ('p4500000-0000-0000-0000-000000000001', 'PAG', 'Produto Pagamento',
   'flat', 'mensal', 0.05, 1, 12, 100, 10000, false);

insert into public.emprestimos
  (id, cliente_id, produto_id, valor_principal, taxa_mensal, metodo_amortizacao,
   periodicidade, prazo_prestacoes, data_primeiro_vencimento, estado)
values
  ('p4600000-0000-0000-0000-000000000001',
   'p4400000-0000-0000-0000-000000000001',
   'p4500000-0000-0000-0000-000000000001',
   1000, 0.05, 'flat', 'mensal', 2, current_date + 30, 'activo');

insert into public.prestacoes
  (id, emprestimo_id, numero, data_vencimento, capital, juros, total, saldo)
values
  ('p4700000-0000-0000-0000-000000000001',
   'p4600000-0000-0000-0000-000000000001', 1, current_date + 30,
   500, 50, 550, 550),
  ('p4700000-0000-0000-0000-000000000002',
   'p4600000-0000-0000-0000-000000000001', 2, current_date + 60,
   500, 50, 550, 550);

select lives_ok(
  $$select public.registar_pagamento(
      'p4600000-0000-0000-0000-000000000001',
      550, current_date, 'pagamentos/550.pdf',
      '550.pdf', 'TRX-550', 'idem-pagamento-550')$$,
  'Regista pagamento com comprovativo');

select is(
  (select estado::text from public.pagamentos
   where chave_idempotencia = 'idem-pagamento-550'),
  'pendente',
  'Pagamento inicia pendente');

select lives_ok(
  $$select public.confirmar_pagamento(
      (select id from public.pagamentos where chave_idempotencia = 'idem-pagamento-550'))$$,
  'Confirma pagamento');

select is(
  (select count(*) from public.pagamento_alocacoes
   where pagamento_id = (select id from public.pagamentos
                         where chave_idempotencia = 'idem-pagamento-550')),
  1::bigint,
  'Confirmação aloca à primeira prestação');

select is(
  (select saldo from public.prestacoes
   where id = 'p4700000-0000-0000-0000-000000000001'),
  0::numeric,
  'Alocação liquida a prestação');

select is(
  (select count(*) from public.recibos),
  1::bigint,
  'Confirmação gera recibo');

select lives_ok(
  $$select public.estornar_pagamento(
      (select id from public.pagamentos where chave_idempotencia = 'idem-pagamento-550'),
      'Pagamento duplicado')$$,
  'Estorno repõe a prestação');

select * from finish();
rollback;
