-- =============================================================================
-- Phakiti - Fase 8: Super Admin (pagamentos de licença, suporte, dispositivos, métricas)
-- Usa uma conta super_admin real: sem instituição e com dispositivo próprio.
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(34);

insert into auth.users (id, email) values
  ('a8000000-0000-0000-0000-000000000001', 'sa.admin@teste.mz'),
  ('a8000000-0000-0000-0000-000000000002', 'sa.oficial@teste.mz'),
  ('b8000000-0000-0000-0000-000000000001', 'sa.admin.b@teste.mz'),
  ('c8000000-0000-0000-0000-000000000001', 'sa.suporte@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('a8100000-0000-0000-0000-000000000001', 'Instituição Licenças A', '800000001'),
  ('b8100000-0000-0000-0000-000000000001', 'Instituição Licenças B', '800000002');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('a8000000-0000-0000-0000-000000000001', 'a8100000-0000-0000-0000-000000000001', 'Admin A', 'admin'),
  ('a8000000-0000-0000-0000-000000000002', 'a8100000-0000-0000-0000-000000000001', 'Oficial A', 'oficial'),
  ('b8000000-0000-0000-0000-000000000001', 'b8100000-0000-0000-0000-000000000001', 'Admin B', 'admin');

-- Conta do Super Admin -------------------------------------------------------------------
select lives_ok(
  $$insert into public.perfis (user_id, instituicao_id, nome, papel)
    values ('c8000000-0000-0000-0000-000000000001', null, 'Suporte Phakiti', 'super_admin')$$,
  'Perfil super_admin sem instituição');
select is((select count(*)::int from public.licencas where user_id = 'c8000000-0000-0000-0000-000000000001'), 0,
  'O Super Admin não recebe licença de instituição');
select lives_ok(
  $$insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado)
    values ('c8200000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', null, 'pc', 'h8-sa', 'PC Suporte', 'activo')$$,
  'Dispositivo do Super Admin sem instituição');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('a8200000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'a8100000-0000-0000-0000-000000000001', 'pc', 'h8-1', 'PC Admin', 'activo'),
  ('a8200000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000002', 'a8100000-0000-0000-0000-000000000001', 'pc', 'h8-2', 'PC Oficial', 'activo'),
  ('a8200000-0000-0000-0000-000000000003', 'a8000000-0000-0000-0000-000000000002', 'a8100000-0000-0000-0000-000000000001', 'telemovel', 'h8-3', 'Telemóvel perdido', 'activo'),
  ('b8200000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000001', 'b8100000-0000-0000-0000-000000000001', 'pc', 'h8-b', 'PC B', 'activo');
insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('a8300000-0000-0000-0000-000000000001', 'a8200000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001'),
  ('a8300000-0000-0000-0000-000000000002', 'a8200000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000002'),
  ('b8300000-0000-0000-0000-000000000001', 'b8200000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000001'),
  ('c8300000-0000-0000-0000-000000000001', 'c8200000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001');

insert into storage.objects (bucket_id, name, owner_id, metadata)
select 'documentos', 'a8100000-0000-0000-0000-000000000001/licencas/' || f, 'a8000000-0000-0000-0000-000000000001',
       '{"mimetype":"application/pdf","size":100}'::jsonb
from unnest(array['p1/recibo.pdf', 'p2/recibo.pdf']) f;

-- Pagamento de licença (instituição) ---------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a8000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"a8300000-0000-0000-0000-000000000002"}';
select throws_like(
  $$select public.submeter_pagamento_licenca(gen_random_uuid(),
      array(select id from public.licencas), 3, 4500, 'mpesa', 'MP123', current_date,
      'a8100000-0000-0000-0000-000000000001/licencas/p1/recibo.pdf', 'recibo.pdf')$$,
  'Só o administrador da instituição pode submeter pagamentos de licença.',
  'Oficial não submete pagamentos de licença');

set local request.jwt.claims = '{"sub":"a8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a8300000-0000-0000-0000-000000000001"}';
select throws_like(
  $$select public.submeter_pagamento_licenca(gen_random_uuid(),
      array(select id from public.licencas), 3, 4500, 'mpesa', 'MP123', current_date,
      'a8100000-0000-0000-0000-000000000001/licencas/p9/inexistente.pdf', 'recibo.pdf')$$,
  'O comprovativo não foi encontrado%',
  'Sem comprovativo carregado é recusado');
select throws_like(
  $$select public.submeter_pagamento_licenca(gen_random_uuid(),
      array['a8000000-0000-0000-0000-00000000dead'::uuid], 3, 4500, 'mpesa', 'MP123', current_date,
      'a8100000-0000-0000-0000-000000000001/licencas/p1/recibo.pdf', 'recibo.pdf')$$,
  'Há licenças que não pertencem à instituição.',
  'Licenças de fora da instituição são recusadas');
select throws_like(
  $$select public.submeter_pagamento_licenca(gen_random_uuid(),
      array(select id from public.licencas), 25, 4500, 'mpesa', 'MP123', current_date,
      'a8100000-0000-0000-0000-000000000001/licencas/p1/recibo.pdf', 'recibo.pdf')$$,
  'Indique entre 1 e 24 meses.',
  'Meses entre 1 e 24');
select lives_ok(
  $$select public.submeter_pagamento_licenca('a8400000-0000-0000-0000-000000000001',
      array(select id from public.licencas where user_id = 'a8000000-0000-0000-0000-000000000001'),
      3, 4500, 'mpesa', 'MP123', current_date,
      'a8100000-0000-0000-0000-000000000001/licencas/p1/recibo.pdf', 'recibo.pdf')$$,
  'Administrador submete pagamento de 3 meses');
select lives_ok(
  $$select public.submeter_pagamento_licenca('a8400000-0000-0000-0000-000000000002',
      array(select id from public.licencas where user_id = 'a8000000-0000-0000-0000-000000000002'),
      1, 1500, 'transferencia', 'TRF-9', current_date,
      'a8100000-0000-0000-0000-000000000001/licencas/p2/recibo.pdf', 'recibo.pdf')$$,
  'Segundo pagamento (1 mês do oficial)');
select is((select estado::text from public.pagamentos_licenca where id = 'a8400000-0000-0000-0000-000000000001'), 'pendente',
  'Pagamento fica em verificação');
select throws_ok(
  $$select public.sa_decidir_pagamento_licenca('a8400000-0000-0000-0000-000000000001', true)$$,
  '42501', null,
  'Administrador da instituição não aprova o próprio pagamento');
select throws_ok($$select public.sa_metricas()$$, '42501', null, 'Administrador não vê as métricas globais');

set local request.jwt.claims = '{"sub":"b8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"b8300000-0000-0000-0000-000000000001"}';
select is((select count(*)::int from public.pagamentos_licenca), 0, 'Outra instituição não vê os pagamentos de licença');

-- Decisão do Super Admin ------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"c8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"c8300000-0000-0000-0000-000000000001"}';
select is((select count(*)::int from public.sa_pagamentos_licenca('pendente') where instituicao_id = 'a8100000-0000-0000-0000-000000000001'), 2,
  'Super Admin vê os pagamentos pendentes');
select lives_ok(
  $$select public.sa_decidir_pagamento_licenca('a8400000-0000-0000-0000-000000000001', true)$$,
  'Super Admin aprova o pagamento');
select is(
  (select row(estado::text, fim::date)::text from public.licencas where user_id = 'a8000000-0000-0000-0000-000000000001'),
  row('activa', (now() + interval '3 months')::date)::text,
  'Licença do trial passa a activa por 3 meses a contar de hoje');
select throws_like(
  $$select public.sa_decidir_pagamento_licenca('a8400000-0000-0000-0000-000000000001', false, 'Sem fundos na conta')$$,
  'Este pagamento já foi decidido.',
  'Não se decide o mesmo pagamento duas vezes');
select throws_like(
  $$select public.sa_decidir_pagamento_licenca('a8400000-0000-0000-0000-000000000002', false)$$,
  'Indique o motivo da rejeição.',
  'Rejeitar exige motivo');
select lives_ok(
  $$select public.sa_decidir_pagamento_licenca('a8400000-0000-0000-0000-000000000002', false, 'Referência não encontrada no extracto')$$,
  'Super Admin rejeita com motivo');
select is(
  (select row(p.estado::text, p.motivo_rejeicao, l.estado::text)::text
   from public.pagamentos_licenca p, public.licencas l
   where p.id = 'a8400000-0000-0000-0000-000000000002' and l.user_id = 'a8000000-0000-0000-0000-000000000002'),
  row('rejeitado', 'Referência não encontrada no extracto', 'trial')::text,
  'Rejeição grava o motivo e não mexe na licença');
select is(
  (select row((m -> 'receita' ->> 'mes_actual')::numeric >= 4500, (m -> 'licencas' ->> 'activas')::int >= 1)::text
   from public.sa_metricas() m),
  row(true, true)::text,
  'Métricas incluem a receita aprovada e a licença activa');

-- Suporte -------------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a8300000-0000-0000-0000-000000000001"}';
select throws_like(
  $$select public.abrir_ticket(gen_random_uuid(), 'Erro', 'tecnico', 'normal', 'O sistema não abre o relatório.')$$,
  'Escreva o assunto%',
  'Assunto com pelo menos 5 caracteres');
select lives_ok(
  $$select public.abrir_ticket('a8500000-0000-0000-0000-000000000001', 'Telemóvel perdido', 'dispositivos', 'alta',
      'O oficial perdeu o telemóvel; precisamos de libertar a vaga.')$$,
  'Administrador abre um pedido de suporte');
select is((select count(*)::int from public.ticket_mensagens where ticket_id = 'a8500000-0000-0000-0000-000000000001'), 1,
  'O pedido nasce com a primeira mensagem');

set local request.jwt.claims = '{"sub":"c8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"c8300000-0000-0000-0000-000000000001"}';
select public.responder_ticket('a8500000-0000-0000-0000-000000000001', 'Confirme o nome do aparelho, por favor.');
select is((select estado::text from public.tickets_suporte where id = 'a8500000-0000-0000-0000-000000000001'), 'aguarda_cliente',
  'Resposta do suporte: aguarda cliente');

set local request.jwt.claims = '{"sub":"a8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a8300000-0000-0000-0000-000000000001"}';
select public.responder_ticket('a8500000-0000-0000-0000-000000000001', 'É o «Telemóvel perdido» do Oficial A.');
select is((select estado::text from public.tickets_suporte where id = 'a8500000-0000-0000-0000-000000000001'), 'em_curso',
  'Resposta do cliente: volta a em curso');
select throws_like(
  $$select public.definir_estado_ticket('a8500000-0000-0000-0000-000000000001', 'resolvido')$$,
  'Só o suporte altera o estado%',
  'Cliente não marca como resolvido');

set local request.jwt.claims = '{"sub":"b8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"b8300000-0000-0000-0000-000000000001"}';
select is((select count(*)::int from public.tickets_suporte) + (select count(*)::int from public.ticket_mensagens), 0,
  'Outra instituição não vê os pedidos nem as mensagens');

-- Libertar dispositivo ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a8300000-0000-0000-0000-000000000001"}';
select throws_ok(
  $$select public.sa_libertar_dispositivo('a8200000-0000-0000-0000-000000000003', 'Pedido no ticket 1')$$,
  '42501', null,
  'Administrador da instituição não usa a função do Super Admin');

set local request.jwt.claims = '{"sub":"c8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"c8300000-0000-0000-0000-000000000001"}';
select throws_like(
  $$select public.sa_libertar_dispositivo('a8200000-0000-0000-0000-000000000003', 'x')$$,
  'Indique o motivo%',
  'Libertar exige motivo');
select lives_ok(
  $$select public.sa_libertar_dispositivo('a8200000-0000-0000-0000-000000000003', 'Pedido no ticket de suporte')$$,
  'Super Admin liberta a vaga');
select is(
  (select row(d.estado::text, a.depois ->> 'motivo')::text
   from public.dispositivos d
   join public.auditoria a on a.registo_id = d.id::text and a.tabela = 'dispositivos' and a.depois ? 'libertado_por'
   where d.id = 'a8200000-0000-0000-0000-000000000003'),
  row('revogado', 'Pedido no ticket de suporte')::text,
  'Dispositivo revogado e motivo na auditoria');

-- Fechar o pedido ---------------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a8000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a8300000-0000-0000-0000-000000000001"}';
select lives_ok(
  $$select public.definir_estado_ticket('a8500000-0000-0000-0000-000000000001', 'fechado')$$,
  'Cliente fecha o próprio pedido');
select throws_like(
  $$select public.responder_ticket('a8500000-0000-0000-0000-000000000001', 'Mais uma coisa...')$$,
  'O pedido está fechado%',
  'Pedido fechado não aceita mensagens');

select * from finish();
rollback;
