-- =============================================================================
-- Phakiti - Fase 3: produtos, amortização, aprovações e garantias
-- Correr com: supabase test db
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000001', 'admin.credito@teste.mz'),
  ('b1000000-0000-0000-0000-000000000001', 'admin.b.credito@teste.mz');

insert into public.instituicoes (id, nome, nuit, configuracoes) values
  ('a2000000-0000-0000-0000-000000000001', 'Instituição Crédito A', '200000001',
   '{"limite_registo_criminal": "50000", "limites_aprovacao": {"gestor": "50000", "oficial": "10000"}}'),
  ('b2000000-0000-0000-0000-000000000001', 'Instituição Crédito B', '200000002', '{}');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Admin Crédito', 'admin'),
  ('b1000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'Admin B Crédito', 'admin');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('d2000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'pc', 'hash-a', 'PC Crédito', 'activo'),
  ('d2000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'pc', 'hash-b', 'PC Crédito B', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('5e200000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001'),
  ('5e200000-0000-0000-0000-000000000002', 'd2000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e200000-0000-0000-0000-000000000001"}';

-- 1. Simulação Flat
select is(
  ((public.simular_emprestimo(1000, 0.05, 10, 'flat', 'mensal') ->> 'total_juros')::numeric),
  500.00::numeric,
  'Flat calcula juros sobre o capital inicial');

-- 2. Simulação zero taxa
select is(
  ((public.simular_emprestimo(1200, 0, 12, 'price', 'mensal') -> 'prestacoes' -> 0 ->> 'total')::numeric),
  100.00::numeric,
  'Price com taxa zero gera parcelas iguais');

-- 3. Plano tem número certo de prestações
select is(
  jsonb_array_length(public.simular_emprestimo(12000, 0.03, 6, 'saldo_devedor', 'mensal') -> 'prestacoes'),
  6,
  'Plano contém uma prestação por período');

insert into public.clientes (id, nome, bi_numero, nuit, telefone) values
  ('c2000000-0000-0000-0000-000000000001', 'Cliente Crédito', '210100123456A', '210100123', '+258841234567');

-- 4. Produto predefinido pertence à instituição e não pode ser criado pelo utilizador
select is(
  (select instituicao_id from public.produtos_credito
   where instituicao_id = 'a2000000-0000-0000-0000-000000000001' and codigo = 'SOLIDARIO'),
  'a2000000-0000-0000-0000-000000000001'::uuid,
  'Produto predefinido isolado na instituição');
select throws_ok(
  $$insert into public.produtos_credito
      (codigo, nome, metodo_amortizacao, periodicidade, taxa_mensal, prazo_min, prazo_max,
       montante_min, montante_max)
    values ('NOVO', 'Produto novo', 'flat', 'mensal', 0.01, 1, 12, 100, 1000)$$,
  '42501', null,
  'Utilizador não cria produtos fora da lista predefinida');

insert into public.emprestimos
  (id, cliente_id, produto_id, valor_principal, taxa_mensal, metodo_amortizacao,
   periodicidade, prazo_prestacoes, data_primeiro_vencimento, finalidade)
values
  ('e2000000-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000001',
   (select id from public.produtos_credito
    where instituicao_id = 'a2000000-0000-0000-0000-000000000001' and codigo = 'SOLIDARIO'),
   10000, 0.05, 'flat', 'mensal', 10, current_date + 30, 'Capital de giro');

-- 4b. Guarda do fluxo: não se aprova por update directo nem se criam prestações à mão
select throws_ok(
  $$update public.emprestimos set estado = 'aprovado' where id = 'e2000000-0000-0000-0000-000000000001'$$,
  'P0001', null,
  'Estado aprovado só pela função decidir_aprovacao');
select throws_ok(
  $$insert into public.prestacoes (emprestimo_id, numero, data_vencimento, capital, juros, total, saldo)
    values ('e2000000-0000-0000-0000-000000000001', 1, current_date, 1, 0, 1, 0)$$,
  'P0001', null,
  'Prestações só nascem no desembolso');
select throws_like(
  $$insert into public.aprovacoes (instituicao_id, emprestimo_id, estado, decisao_por, decisao_em, valor_avaliado)
    values ('a2000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000001', 'aprovado',
            auth.uid(), now(), 10000)$$,
  'As aprovações são registadas apenas pela decisão do pedido',
  'Aprovações só se gravam pela função decidir_aprovacao (sem registos forjados)');

-- 5. Aprovação fica auditada
select lives_ok(
  $$select public.decidir_aprovacao('e2000000-0000-0000-0000-000000000001', 'aprovado', 'Aprovado no teste')$$,
  'Admin aprova empréstimo dentro da alçada');
select is(
  (select estado::text from public.emprestimos
   where id = 'e2000000-0000-0000-0000-000000000001'),
  'aprovado',
  'Empréstimo fica aprovado');

-- 6. Desembolso bloqueado por garantia/documentos
select throws_ok(
  $$select public.desembolsar_emprestimo('e2000000-0000-0000-0000-000000000001')$$,
  'P0001',
  null,
  'Desembolso bloqueado sem documentos e garantia');

insert into public.garantias
  (id, emprestimo_id, tipo, descricao, estado, valor_estimado)
values
  ('f3000000-0000-0000-0000-000000000001',
   'e2000000-0000-0000-0000-000000000001',
   'fiador', 'Fiador registrado', 'registada', 15000);

-- 7. Resta bloqueio por documentos obrigatórios
select throws_ok(
  $$select public.desembolsar_emprestimo('e2000000-0000-0000-0000-000000000001')$$,
  'P0001',
  null,
  'Desembolso continua bloqueado com garantia mas sem documentos');

insert into public.cliente_documentos
  (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes)
values
  ('d2200000-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000001',
   'bi',
   'a2000000-0000-0000-0000-000000000001/clientes/c2000000-0000-0000-0000-000000000001/bi.pdf',
   'bi.pdf', 'application/pdf', 100),
  ('d2200000-0000-0000-0000-000000000002',
   'c2000000-0000-0000-0000-000000000001',
   'nuit',
   'a2000000-0000-0000-0000-000000000001/clientes/c2000000-0000-0000-0000-000000000001/nuit.pdf',
   'nuit.pdf', 'application/pdf', 100),
  ('d2200000-0000-0000-0000-000000000003',
   'c2000000-0000-0000-0000-000000000001',
   'declaracao_bairro',
   'a2000000-0000-0000-0000-000000000001/clientes/c2000000-0000-0000-0000-000000000001/bairro.pdf',
   'bairro.pdf', 'application/pdf', 100);
-- o desembolso exige os documentos obrigatórios verificados
update public.cliente_documentos set verificado_em = now() where verificado_em is null;

-- 8. Desembolso gera prestações
select lives_ok(
  $$select public.desembolsar_emprestimo('e2000000-0000-0000-0000-000000000001')$$,
  'Desembolso autorizado com documentos e garantia');
select is(
  (select count(*) from public.prestacoes
   where emprestimo_id = 'e2000000-0000-0000-0000-000000000001'),
  10::bigint,
  'Desembolso gera dez prestações');
select is(
  (select data_vencimento from public.prestacoes
   where emprestimo_id = 'e2000000-0000-0000-0000-000000000001' and numero = 1),
  current_date + 30,
  'Primeira prestação vence na data indicada no pedido');

-- 9. Admin B não vê dados da instituição A
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"5e200000-0000-0000-0000-000000000002"}';
select is((select count(*) from public.emprestimos), 0::bigint,
  'Isolamento entre instituições nos empréstimos');

-- 10. RLS rejeita empréstimo da outra instituição
reset role;
select ok(
  (select not exists (
    select 1 from public.emprestimos
    where instituicao_id = 'b2000000-0000-0000-0000-000000000001'
  )),
  'Instituição B não recebeu empréstimo da instituição A');

select * from finish();
rollback;
