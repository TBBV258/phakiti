-- =============================================================================
-- Phakiti - Fase 6: livro de reclamações (registo, prazos, resposta e relatório)
-- =============================================================================

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(24);

insert into auth.users (id, email) values
  ('a6000000-0000-0000-0000-000000000001', 'rec.perfil@teste.mz'),
  ('a6000000-0000-0000-0000-000000000002', 'rec.oficial@teste.mz'),
  ('a6000000-0000-0000-0000-000000000003', 'rec.auditor@teste.mz'),
  ('b6000000-0000-0000-0000-000000000001', 'rec.admin.b@teste.mz');

insert into public.instituicoes (id, nome, nuit) values
  ('a6100000-0000-0000-0000-000000000001', 'Instituição Reclamações A', '600000001'),
  ('b6100000-0000-0000-0000-000000000001', 'Instituição Reclamações B', '600000002');

insert into public.perfis (user_id, instituicao_id, nome, papel) values
  ('a6000000-0000-0000-0000-000000000001', 'a6100000-0000-0000-0000-000000000001', 'Gestor de Reclamações', 'reclamacoes'),
  ('a6000000-0000-0000-0000-000000000002', 'a6100000-0000-0000-0000-000000000001', 'Oficial', 'oficial'),
  ('a6000000-0000-0000-0000-000000000003', 'a6100000-0000-0000-0000-000000000001', 'Auditor', 'auditor'),
  ('b6000000-0000-0000-0000-000000000001', 'b6100000-0000-0000-0000-000000000001', 'Admin B', 'admin');

insert into public.dispositivos (id, user_id, instituicao_id, tipo, device_key_hash, nome, estado) values
  ('a6200000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'a6100000-0000-0000-0000-000000000001', 'pc', 'h6-1', 'PC Reclamações', 'activo'),
  ('a6200000-0000-0000-0000-000000000002', 'a6000000-0000-0000-0000-000000000002', 'a6100000-0000-0000-0000-000000000001', 'pc', 'h6-2', 'PC Oficial', 'activo'),
  ('a6200000-0000-0000-0000-000000000003', 'a6000000-0000-0000-0000-000000000003', 'a6100000-0000-0000-0000-000000000001', 'pc', 'h6-3', 'PC Auditor', 'activo'),
  ('b6200000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'b6100000-0000-0000-0000-000000000001', 'pc', 'h6-b', 'PC B', 'activo');

insert into public.sessoes_dispositivo (session_id, dispositivo_id, user_id) values
  ('a6300000-0000-0000-0000-000000000001', 'a6200000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001'),
  ('a6300000-0000-0000-0000-000000000002', 'a6200000-0000-0000-0000-000000000002', 'a6000000-0000-0000-0000-000000000002'),
  ('a6300000-0000-0000-0000-000000000003', 'a6200000-0000-0000-0000-000000000003', 'a6000000-0000-0000-0000-000000000003'),
  ('b6300000-0000-0000-0000-000000000001', 'b6200000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001');

-- Registo ----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"a6000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"a6300000-0000-0000-0000-000000000001"}';

select throws_like(
  $$select public.registar_reclamacao(gen_random_uuid(), 'Jo', '110100123456A', null, 'Bairro Central, Maputo',
      '+258841111111', 'presencial', 'atendimento', 'Fui mal atendido no balcão.', now(), true)$$,
  'Indique o nome do reclamante.',
  'Nome do reclamante obrigatório');
select throws_like(
  $$select public.registar_reclamacao(gen_random_uuid(), 'João Mabunda', '110100123456A', null, 'Bairro Central, Maputo',
      '+258841111111', 'presencial', 'atendimento', 'Curto', now(), true)$$,
  'Descreva a reclamação%',
  'Descrição com pelo menos 10 caracteres');
select throws_like(
  $$select public.registar_reclamacao(gen_random_uuid(), 'João Mabunda', '110100123456A', null, 'Bairro Central, Maputo',
      '+258841111111', 'presencial', 'atendimento', 'Fui mal atendido no balcão.', now() + interval '1 day', true)$$,
  'A data de recepção não pode ser no futuro.',
  'Data de recepção no futuro é recusada');

select lives_ok(
  $$select public.registar_reclamacao('a6400000-0000-0000-0000-000000000001', 'João Mabunda', '110100123456A', null,
      'Bairro Central, Maputo', '+258841111111', 'presencial', 'juros_encargos',
      'Cobraram juros acima do contratado.', now(), true)$$,
  'Perfil Reclamações regista uma reclamação');
select lives_ok(
  $$select public.registar_reclamacao('a6400000-0000-0000-0000-000000000002', 'Maria Cossa', '110100654321B', null,
      'Bairro Polana, Maputo', '+258842222222', 'whatsapp', 'atendimento',
      'Ninguém responde às mensagens.', now(), false)$$,
  'Segunda reclamação');
select lives_ok(
  $$select public.registar_reclamacao('a6400000-0000-0000-0000-000000000003', 'Pedro Sitoe', '110100999999C', null,
      'Matola Rio', '+258843333333', 'carta', 'cobranca',
      'Cobrador visitou fora de horas.', now() - interval '31 days', true)$$,
  'Reclamação recebida há 31 dias (registo tardio)');

select is(
  (select array_agg(numero order by recebida_em desc, numero)::text from public.reclamacoes),
  '{REC-' || extract(year from now() at time zone 'Africa/Maputo') || '-00001,REC-'
    || extract(year from now() at time zone 'Africa/Maputo') || '-00002,REC-'
    || extract(year from (now() - interval '31 days') at time zone 'Africa/Maputo') || '-'
    || case when extract(year from now() at time zone 'Africa/Maputo') = extract(year from (now() - interval '31 days') at time zone 'Africa/Maputo')
            then '00003' else '00001' end || '}',
  'Numeração sequencial por instituição e ano (REC-AAAA-00001)');
select is(
  (select row(estado::text, prazo_resposta, reclamante_nacionalidade)::text from public.reclamacoes
   where id = 'a6400000-0000-0000-0000-000000000001'),
  row('registada', ((now() at time zone 'Africa/Maputo')::date + 30), 'Moçambicana')::text,
  'Prazo de resposta de 30 dias; nacionalidade por omissão');

select throws_ok(
  $$update public.reclamacoes set conteudo = 'alterado' where id = 'a6400000-0000-0000-0000-000000000001'$$,
  '42501', null,
  'A reclamação não se altera directamente (só pelas funções)');
select throws_ok(
  $$delete from public.reclamacoes where id = 'a6400000-0000-0000-0000-000000000001'$$,
  '42501', null,
  'A reclamação não se apaga');

-- Prorrogação ------------------------------------------------------------------------
select throws_like(
  $$select public.prorrogar_reclamacao('a6400000-0000-0000-0000-000000000002', 'curto')$$,
  'Justifique a prorrogação%',
  'Prorrogação exige justificação');
select lives_ok(
  $$select public.prorrogar_reclamacao('a6400000-0000-0000-0000-000000000002', 'Aguardamos o extracto do banco.')$$,
  'Prorrogação dentro do prazo');
select is(
  (select row(estado::text, prazo_resposta)::text from public.reclamacoes where id = 'a6400000-0000-0000-0000-000000000002'),
  row('prorrogada', ((now() at time zone 'Africa/Maputo')::date + 40))::text,
  'Prazo passa a 40 dias');
select throws_like(
  $$select public.prorrogar_reclamacao('a6400000-0000-0000-0000-000000000002', 'Precisamos de mais tempo ainda.')$$,
  'O prazo só pode ser prorrogado uma vez.',
  'Só uma prorrogação');
select throws_like(
  $$select public.prorrogar_reclamacao('a6400000-0000-0000-0000-000000000003', 'Aguardamos o relatório do cobrador.')$$,
  'O prazo de 30 dias já terminou%',
  'Depois do prazo já não se prorroga');

-- Resposta -----------------------------------------------------------------------------
select throws_like(
  $$select public.responder_reclamacao('a6400000-0000-0000-0000-000000000001', 'Corrigimos o valor cobrado.', null, null, null)$$,
  'Indique se a reclamação é procedente.',
  'Resposta exige indicar se é procedente');
select lives_ok(
  $$select public.responder_reclamacao('a6400000-0000-0000-0000-000000000001', 'Corrigimos o valor cobrado.', true,
      'Erro na taxa do produto', 'Revisão das taxas configuradas')$$,
  'Reclamação respondida');
select throws_like(
  $$select public.responder_reclamacao('a6400000-0000-0000-0000-000000000001', 'Segunda resposta ao cliente.', false, null, null)$$,
  'A reclamação já foi respondida.',
  'Não se responde duas vezes');

-- Relatório mensal -----------------------------------------------------------------------
select is(
  (select jsonb_build_object('recebidas', r -> 'recebidas', 'respondidas', r -> 'respondidas',
          'no_prazo', r -> 'respondidas_no_prazo', 'procedentes', r -> 'procedentes',
          'prorrogadas', r -> 'prorrogadas', 'pendentes_inicio', r -> 'pendentes_inicio',
          'pendentes_fim', r -> 'pendentes_fim', 'fora_prazo', r -> 'pendentes_fora_prazo')
   from public.relatorio_reclamacoes_mensal(
          extract(year from now() at time zone 'Africa/Maputo')::int,
          extract(month from now() at time zone 'Africa/Maputo')::int) r),
  '{"recebidas": 2, "respondidas": 1, "no_prazo": 1, "procedentes": 1, "prorrogadas": 1, "pendentes_inicio": 1, "pendentes_fim": 2, "fora_prazo": 1}'::jsonb,
  'Relatório do mês: recebidas, respondidas no prazo, prorrogadas e pendentes fora do prazo');

-- Permissões e isolamento ----------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"a6000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"a6300000-0000-0000-0000-000000000002"}';
select throws_like(
  $$select public.registar_reclamacao(gen_random_uuid(), 'Outro Cliente', '110100777777D', null, 'Maputo Baixa',
      '+258844444444', 'telefone', 'outro', 'Quero apresentar uma queixa.', now(), true)$$,
  'Sem permissão%',
  'Oficial não regista reclamações');
select is((select count(*)::int from public.reclamacoes), 0, 'Oficial não lê o livro de reclamações');

set local request.jwt.claims = '{"sub":"a6000000-0000-0000-0000-000000000003","role":"authenticated","session_id":"a6300000-0000-0000-0000-000000000003"}';
select is((select count(*)::int from public.reclamacoes), 3, 'Auditor lê o livro de reclamações');
select lives_ok(
  $select public.relatorio_reclamacoes_mensal(extract(year from now())::int, extract(month from now())::int)$,
  'Auditor obtém o relatório mensal');

set local request.jwt.claims = '{"sub":"b6000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"b6300000-0000-0000-0000-000000000001"}';
select is((select count(*)::int from public.reclamacoes), 0, 'Outra instituição não vê as reclamações');

select * from finish();
rollback;
