-- =============================================================================
-- Phakiti - Fase 4: pagamentos, alocações e estornos
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a4000000-0000-0000-0000-000000000001', 'pagamentos.admin@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('a4100000-0000-0000-0000-000000000001', 'Instituição Pagamentos', '400000001');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('a4000000-0000-0000-0000-000000000001',
   'a4100000-0000-0000-0000-000000000001', 'Admin Pagamentos', 'admin');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('a4200000-0000-0000-0000-000000000001',
   'a4000000-0000-0000-0000-000000000001',
   'a4100000-0000-0000-0000-000000000001', 'pc', 'hash-pagamentos', 'PC Pagamentos', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('a4300000-0000-0000-0000-000000000001',
   'a4200000-0000-0000-0000-000000000001',
   'a4000000-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a4300000-0000-0000-0000-000000000001"}';

insert into public.clientes (id, nome, bi_numero, telefone) values
  ('a4400000-0000-0000-0000-000000000001',
   'Cliente Pagamento', '410100123456A', '+258841234567');

insert into public.cliente_documentos
  (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes)
values
  ('a4410000-0000-0000-0000-000000000001',
   'a4400000-0000-0000-0000-000000000001', 'bi',
   'a4100000-0000-0000-0000-000000000001/clientes/a4400000-0000-0000-0000-000000000001/bi.pdf',
   'bi.pdf', 'application/pdf', 100),
  ('a4410000-0000-0000-0000-000000000002',
   'a4400000-0000-0000-0000-000000000001', 'nuit',
   'a4100000-0000-0000-0000-000000000001/clientes/a4400000-0000-0000-0000-000000000001/nuit.pdf',
   'nuit.pdf', 'application/pdf', 100),
  ('a4410000-0000-0000-0000-000000000003',
   'a4400000-0000-0000-0000-000000000001', 'declaracao_bairro',
   'a4100000-0000-0000-0000-000000000001/clientes/a4400000-0000-0000-0000-000000000001/bairro.pdf',
   'bairro.pdf', 'application/pdf', 100);
-- o desembolso exige os documentos obrigatórios verificados
update public.cliente_documentos set verificado_em = now() where verificado_em is null;

insert into public.emprestimos
  (id, cliente_id, produto_id, valor_principal, taxa_mensal, metodo_amortizacao,
   periodicidade, prazo_prestacoes, data_primeiro_vencimento, finalidade)
values (
  'a4600000-0000-0000-0000-000000000001',
  'a4400000-0000-0000-0000-000000000001',
  (select id from public.produtos_credito
   where instituicao_id = 'a4100000-0000-0000-0000-000000000001' and codigo = 'MICRO'),
  1000, 0.05, 'flat', 'mensal', 2, current_date + 30, 'Teste de pagamento'
);

select lives_ok(
  $$select public.decidir_aprovacao(
      'a4600000-0000-0000-0000-000000000001', 'aprovado', 'Aprovado no teste')$$,
  'Pedido aprovado pelo fluxo de crédito');
select lives_ok(
  $$select public.desembolsar_emprestimo('a4600000-0000-0000-0000-000000000001')$$,
  'Empréstimo desembolsado pelo fluxo de crédito');

reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('documentos',
   'a4100000-0000-0000-0000-000000000001/pagamentos/a4600000-0000-0000-0000-000000000001/comprovativo.pdf',
   'a4000000-0000-0000-0000-000000000001',
   '{"mimetype":"application/pdf","size":100}'::jsonb);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a4000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a4300000-0000-0000-0000-000000000001"}';

select throws_ok(
  $$select public.registar_pagamento(
      'a4600000-0000-0000-0000-000000000001',
      550, current_date,
      'a4100000-0000-0000-0000-000000000001/pagamentos/a4600000-0000-0000-0000-000000000001/inexistente.pdf',
      'inexistente.pdf', 'TRX-550', 'idem-pagamento-550')$$,
  'P0001', 'O comprovativo não foi encontrado no armazenamento.',
  'Recusa comprovativo que não existe no bucket');

select throws_ok(
  $$insert into public.pagamentos
      (emprestimo_id, valor, data_pagamento, comprovativo_path)
    values ('a4600000-0000-0000-0000-000000000001', 550, current_date,
      'a4100000-0000-0000-0000-000000000001/pagamentos/a4600000-0000-0000-0000-000000000001/comprovativo.pdf')$$,
  '42501', null,
  'Cliente não pode inserir pagamentos sem a função autorizada');

select lives_ok(
  $$select public.registar_pagamento(
      'a4600000-0000-0000-0000-000000000001',
      550, current_date,
      'a4100000-0000-0000-0000-000000000001/pagamentos/a4600000-0000-0000-0000-000000000001/comprovativo.pdf',
      'comprovativo.pdf', 'TRX-550', 'idem-pagamento-550')$$,
  'Regista pagamento com comprovativo válido');

select is(
  public.registar_pagamento(
    'a4600000-0000-0000-0000-000000000001',
    550, current_date,
    'a4100000-0000-0000-0000-000000000001/pagamentos/a4600000-0000-0000-0000-000000000001/comprovativo.pdf',
    'comprovativo.pdf', 'TRX-550', 'idem-pagamento-550'
  ),
  (select id from public.pagamentos where chave_idempotencia = 'idem-pagamento-550'),
  'Repetir a chave devolve o mesmo pagamento');

select is(
  (select estado::text from public.pagamentos where chave_idempotencia = 'idem-pagamento-550'),
  'pendente',
  'Pagamento inicia pendente');

select lives_ok(
  $$select public.confirmar_pagamento(
      (select id from public.pagamentos where chave_idempotencia = 'idem-pagamento-550'))$$,
  'Confirma pagamento');

select is(
  (select juros + capital from public.pagamento_alocacoes
   where pagamento_id = (select id from public.pagamentos
                         where chave_idempotencia = 'idem-pagamento-550')),
  550::numeric,
  'Aloca juros antes do capital na prestação');

select is(
  (select numero from public.recibos
   where pagamento_id = (select id from public.pagamentos
                         where chave_idempotencia = 'idem-pagamento-550')),
  '000001',
  'Primeiro recibo recebe numeração correcta');

select lives_ok(
  $$select public.estornar_pagamento(
      (select id from public.pagamentos where chave_idempotencia = 'idem-pagamento-550'),
      'Pagamento duplicado')$$,
  'Estorno cria movimento compensatório');

select is(
  (select saldo from public.prestacoes
   where emprestimo_id = 'a4600000-0000-0000-0000-000000000001' and numero = 1),
  500::numeric,
  'Plano original mantém o saldo projectado imutável');

select is(
  (select sum(a.capital * case when p.tipo = 'normal' then 1 else -1 end)
   from public.pagamento_alocacoes a
   join public.pagamentos p on p.id = a.pagamento_id
   where a.prestacao_id = (
     select id from public.prestacoes
     where emprestimo_id = 'a4600000-0000-0000-0000-000000000001' and numero = 1
   )),
  0::numeric,
  'Estorno compensa as alocações sem apagar movimentos');

select * from finish();
rollback;
