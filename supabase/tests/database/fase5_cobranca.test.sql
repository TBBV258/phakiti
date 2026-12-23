-- =============================================================================
-- Phakiti - Fase 5: situação de crédito, mora, cobranças, acordos e pontuação
-- Os gatilhos de recálculo são diferidos (fim da transacção); aqui o cálculo é
-- chamado directamente, como faz o job diário.
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(30);

insert into auth.users (id, email) values
  ('a5000000-0000-0000-0000-000000000001', 'cobranca.admin@teste.mz'),
  ('a5000000-0000-0000-0000-000000000002', 'cobranca.oficial@teste.mz'),
  ('a5000000-0000-0000-0000-000000000003', 'cobranca.caixa@teste.mz'),
  ('b5000000-0000-0000-0000-000000000001', 'cobranca.admin.b@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('a5100000-0000-0000-0000-000000000001', 'Instituição Cobrança A', '500000001'),
  ('b5100000-0000-0000-0000-000000000001', 'Instituição Cobrança B', '500000002');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('a5000000-0000-0000-0000-000000000001', 'a5100000-0000-0000-0000-000000000001', 'Admin Cobrança', 'admin'),
  ('a5000000-0000-0000-0000-000000000002', 'a5100000-0000-0000-0000-000000000001', 'Oficial Cobrança', 'oficial'),
  ('a5000000-0000-0000-0000-000000000003', 'a5100000-0000-0000-0000-000000000001', 'Caixa Cobrança', 'caixa'),
  ('b5000000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000001', 'Admin B', 'admin');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('a5200000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'a5100000-0000-0000-0000-000000000001', 'pc', 'h5-1', 'PC Admin', 'activo'),
  ('a5200000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-000000000002', 'a5100000-0000-0000-0000-000000000001', 'pc', 'h5-2', 'PC Oficial', 'activo'),
  ('a5200000-0000-0000-0000-000000000003', 'a5000000-0000-0000-0000-000000000003', 'a5100000-0000-0000-0000-000000000001', 'pc', 'h5-3', 'PC Caixa', 'activo'),
  ('b5200000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000001', 'pc', 'h5-b', 'PC B', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('a5300000-0000-0000-0000-000000000001', 'a5200000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001'),
  ('a5300000-0000-0000-0000-000000000002', 'a5200000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-000000000002'),
  ('a5300000-0000-0000-0000-000000000003', 'a5200000-0000-0000-0000-000000000003', 'a5000000-0000-0000-0000-000000000003'),
  ('b5300000-0000-0000-0000-000000000001', 'b5200000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000001');

-- Configuração de cobrança ----------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a5300000-0000-0000-0000-000000000001"}';

select throws_like(
  $$select public.guardar_configuracao_cobranca(0.03, 0, 1, 31, 91, 6, 3, 0.10)$$,
  'A taxa de juros de mora tem de estar entre 0% e 2%%',
  'Taxa de mora acima de 2% ao ano é recusada (Aviso 8/GBM/2021)');
select throws_like(
  $$select public.guardar_configuracao_cobranca(0.02, 0, 1, 91, 31, 6, 3, 0.10)$$,
  'Os limites das classes têm de crescer%',
  'Limiares de risco têm de crescer');
select lives_ok(
  $$select public.guardar_configuracao_cobranca(0.02, 0, 1, 31, 91, 6, 3, 0.10)$$,
  'Configuração válida guardada');

-- Empréstimo com duas prestações vencidas (40 e 10 dias) ------------------------------
insert into public.clientes (id, nome, bi_numero, telefone) values
  ('a5400000-0000-0000-0000-000000000001', 'Cliente em Atraso', '510100123456A', '+258841234500');
insert into public.cliente_documentos (id, cliente_id, tipo, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes)
select gen_random_uuid(), 'a5400000-0000-0000-0000-000000000001', t::public.tipo_documento_cliente,
       'a5100000-0000-0000-0000-000000000001/clientes/a5400000-0000-0000-0000-000000000001/' || t || '.pdf',
       t || '.pdf', 'application/pdf', 100
from unnest(array['bi', 'nuit', 'declaracao_bairro']) t;
update public.cliente_documentos set verificado_em = now() where verificado_em is null;

insert into public.emprestimos
  (id, cliente_id, produto_id, valor_principal, taxa_mensal, metodo_amortizacao,
   periodicidade, prazo_prestacoes, data_primeiro_vencimento, finalidade)
values (
  'a5600000-0000-0000-0000-000000000001', 'a5400000-0000-0000-0000-000000000001',
  (select id from public.produtos_credito where instituicao_id = 'a5100000-0000-0000-0000-000000000001' and codigo = 'MICRO'),
  1000, 0.05, 'flat', 'mensal', 3, current_date - 40, 'Teste de cobrança');
select public.decidir_aprovacao('a5600000-0000-0000-0000-000000000001', 'aprovado', 'Aprovado no teste');
select public.desembolsar_emprestimo('a5600000-0000-0000-0000-000000000001');

-- Cálculo diário -------------------------------------------------------------------
reset role;
select is(private.calcular_situacao_credito('a5100000-0000-0000-0000-000000000001'), 1,
  'Cálculo processa o empréstimo activo da instituição');

select is(
  (select row(dias_atraso, prestacoes_em_atraso, classe_risco::text)::text from public.situacao_credito
   where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  row(40, 2, 'risco')::text,
  '40 dias de atraso em 2 prestações: classe risco (limiar 31)');
select is(
  (select mora_em_divida from public.situacao_credito where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  1.05::numeric,
  'Mora = PV × 2% × dias / 365 (0,84 + 0,21)');
select is(
  (select valor_em_atraso from public.situacao_credito where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  767.71::numeric,
  'Valor em atraso = 2 prestações (766,66) + mora (1,05)');
select is(private.calcular_situacao_credito('a5100000-0000-0000-0000-000000000001', 'a5600000-0000-0000-0000-000000000001'), 1,
  'Recalcular no mesmo dia não volta a somar mora');
select is(
  (select mora_em_divida from public.situacao_credito where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  1.05::numeric,
  'Mora não duplica');
select is(
  (select row(estado::text, dias_atraso_inicial)::text from public.cobrancas
   where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  row('aberta', 40)::text,
  'Atraso abre uma tarefa de cobrança');

-- Contactos e atribuição -------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-0000-0000-000000000003","role":"authenticated","session_id":"a5300000-0000-0000-0000-000000000003"}';
select throws_like(
  $$select public.registar_contacto_cobranca(gen_random_uuid(),
      (select id from public.cobrancas where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
      'chamada', 'sem_resposta')$$,
  'Sem permissão%',
  'Caixa vê a cobrança mas não regista contactos');

set local request.jwt.claims = '{"sub":"a5000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"a5300000-0000-0000-0000-000000000002"}';
select throws_like(
  $$select public.registar_contacto_cobranca(gen_random_uuid(),
      (select id from public.cobrancas where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
      'chamada', 'promessa_pagamento')$$,
  'Indique a data prometida%',
  'Promessa de pagamento exige data');
select lives_ok(
  $$select public.registar_contacto_cobranca('a5700000-0000-0000-0000-000000000001',
      (select id from public.cobrancas where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
      'chamada', 'promessa_pagamento', 'Promete pagar sexta', current_date + 3, 200)$$,
  'Oficial regista promessa de pagamento');
select is(
  (select row(estado::text, atribuida_a, proxima_accao)::text from public.cobrancas
   where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  row('em_curso', 'a5000000-0000-0000-0000-000000000002'::uuid, current_date + 3)::text,
  'Cobrança fica em curso, atribuída ao oficial, próxima acção na data prometida');

set local request.jwt.claims = '{"sub":"a5000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a5300000-0000-0000-0000-000000000001"}';
select throws_like(
  $$select public.atribuir_cobranca(
      (select id from public.cobrancas where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
      'b5000000-0000-0000-0000-000000000001')$$,
  'Utilizador não encontrado nesta instituição.',
  'Não atribui a utilizador de outra instituição');

-- Acordos de pagamento -----------------------------------------------------------------
select throws_like(
  $$select public.criar_acordo_pagamento(gen_random_uuid(), 'a5600000-0000-0000-0000-000000000001',
      800, current_date, 3, 'mensal', current_date + 30)$$,
  'A entrada cobre todo o atraso%',
  'Entrada que cobre o atraso: usar pagamento normal');
select throws_like(
  $$select public.criar_acordo_pagamento(gen_random_uuid(), 'a5600000-0000-0000-0000-000000000001',
      50, current_date, 3, 'mensal', current_date + 30)$$,
  'A entrada mínima definida pela instituição é 76.77 MT.',
  'Entrada abaixo dos 10% configurados é recusada');
select throws_like(
  $$select public.criar_acordo_pagamento(gen_random_uuid(), 'a5600000-0000-0000-0000-000000000001',
      100, current_date, 7, 'mensal', current_date + 30)$$,
  'O acordo pode ter de 1 a 6 prestações.',
  'Máximo de prestações configurado é respeitado');
select lives_ok(
  $$select public.criar_acordo_pagamento('a5800000-0000-0000-0000-000000000001', 'a5600000-0000-0000-0000-000000000001',
      100, current_date, 3, 'mensal', current_date + 30)$$,
  'Acordo com entrada e 3 prestações mensais');
select is(
  (select row(valor_acordado, entrada, dias_tolerancia)::text from public.acordos_pagamento
   where id = 'a5800000-0000-0000-0000-000000000001'),
  row(767.71, 100.00, 3)::text,
  'Acordo cobre todo o atraso, com a tolerância configurada');
select is(
  (select array_agg(valor order by numero)::text from public.acordo_prestacoes
   where acordo_id = 'a5800000-0000-0000-0000-000000000001'),
  '{100.00,222.57,222.57,222.57}',
  'Entrada + 3 prestações somam o valor acordado');
select throws_like(
  $$select public.criar_acordo_pagamento(gen_random_uuid(), 'a5600000-0000-0000-0000-000000000001',
      100, current_date, 3, 'mensal', current_date + 30)$$,
  'Este empréstimo já tem um acordo de pagamento activo.',
  'Só um acordo activo por empréstimo');

reset role;
select private.calcular_situacao_credito('a5100000-0000-0000-0000-000000000001', 'a5600000-0000-0000-0000-000000000001');
select is(
  (select estado::text from public.acordos_pagamento where id = 'a5800000-0000-0000-0000-000000000001'),
  'activo',
  'Acordo sem prestações vencidas continua activo no recálculo');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a5300000-0000-0000-0000-000000000001"}';
select throws_like(
  $$select public.cancelar_acordo_pagamento('a5800000-0000-0000-0000-000000000001', ' ')$$,
  'Indique o motivo do cancelamento.',
  'Cancelar exige motivo');
select lives_ok(
  $$select public.cancelar_acordo_pagamento('a5800000-0000-0000-0000-000000000001', 'Cliente desistiu do acordo')$$,
  'Acordo cancelado com motivo');

-- Pontuação e carteira ------------------------------------------------------------------
select ok(
  (select (public.pontuacao_cliente('a5400000-0000-0000-0000-000000000001') ->> 'pontuacao')::int between 0 and 59),
  'Cliente em risco tem pontuação de risco elevado (abaixo de 60)');
select lives_ok($$select public.resumo_carteira()$$, 'Resumo da carteira calcula');

-- Isolamento ----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"b5000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"b5300000-0000-0000-0000-000000000001"}';
select is(
  (select count(*)::int from public.cobrancas) + (select count(*)::int from public.situacao_credito)
  + (select count(*)::int from public.acordos_pagamento) + (select count(*)::int from public.cobranca_contactos),
  0,
  'Outra instituição não vê cobranças, situação, acordos nem contactos');

-- Regularização ---------------------------------------------------------------------------
reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('documentos', 'a5100000-0000-0000-0000-000000000001/pagamentos/a5600000-0000-0000-0000-000000000001/regulariza.pdf',
   'a5000000-0000-0000-0000-000000000001', '{"mimetype":"application/pdf","size":100}'::jsonb);
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a5300000-0000-0000-0000-000000000001"}';
select public.confirmar_pagamento(public.registar_pagamento('a5600000-0000-0000-0000-000000000001', 767.71, current_date,
  'a5100000-0000-0000-0000-000000000001/pagamentos/a5600000-0000-0000-0000-000000000001/regulariza.pdf',
  'regulariza.pdf', 'TRX-REG', 'idem-regulariza'));

reset role;
select private.calcular_situacao_credito('a5100000-0000-0000-0000-000000000001', 'a5600000-0000-0000-0000-000000000001');
select is(
  (select row(dias_atraso, classe_risco::text, mora_em_divida)::text from public.situacao_credito
   where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  row(0, 'normal', 0.00)::text,
  'Pagar o atraso (incluindo a mora) volta a classe normal');
select is(
  (select estado::text from public.cobrancas where emprestimo_id = 'a5600000-0000-0000-0000-000000000001'),
  'resolvida',
  'Cobrança fica resolvida quando o atraso é regularizado');

select * from finish();
rollback;
