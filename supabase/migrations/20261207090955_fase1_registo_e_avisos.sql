-- =============================================================================
-- Phakiti — Fase 1 (continuação): registo de instituição, avisos de trial
--
-- 1. public.concluir_registo_instituicao(): o utilizador autenticado sem perfil
--    cria a sua instituição e fica como admin (a licença trial de 45 dias é
--    criada pelo trigger perfis_criar_licenca).
-- 2. private.gerar_avisos_licenca(): job diário (pg_cron) que regista os avisos
--    aos 30, 15, 5, 3 e 1 dias e marca trials expirados.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Registo da instituição (onboarding do trial)
-- -----------------------------------------------------------------------------

create or replace function public.concluir_registo_instituicao(
  p_nome_instituicao text,
  p_nuit             text,
  p_nr_registo_bm    text,
  p_contacto         text,
  p_morada           text,
  p_nome_admin       text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id        uuid := (select auth.uid());
  v_instituicao_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Sessão inválida.';
  end if;

  if exists (select 1 from public.perfis p where p.user_id = v_user_id) then
    raise exception using errcode = 'P0001', message = 'Este utilizador já pertence a uma instituição.';
  end if;

  p_nome_instituicao := nullif(btrim(p_nome_instituicao), '');
  p_nuit             := nullif(regexp_replace(coalesce(p_nuit, ''), '\s', '', 'g'), '');
  p_nr_registo_bm    := nullif(btrim(p_nr_registo_bm), '');
  p_nome_admin       := nullif(btrim(p_nome_admin), '');

  if p_nome_instituicao is null or length(p_nome_instituicao) > 200 then
    raise exception using errcode = 'P0001', message = 'Nome da instituição inválido.';
  end if;
  if p_nome_admin is null or length(p_nome_admin) > 120 then
    raise exception using errcode = 'P0001', message = 'Nome do administrador inválido.';
  end if;
  -- NUIT moçambicano: 9 dígitos
  if p_nuit is null or p_nuit !~ '^\d{9}$' then
    raise exception using errcode = 'P0001', message = 'NUIT inválido (9 dígitos).';
  end if;
  -- L5: operadores de microcrédito requerem registo no BM
  if p_nr_registo_bm is null or length(p_nr_registo_bm) > 60 then
    raise exception using errcode = 'P0001', message = 'Número de registo no Banco de Moçambique obrigatório.';
  end if;
  if exists (select 1 from public.instituicoes i where i.nuit = p_nuit) then
    raise exception using errcode = 'P0001', message = 'Já existe uma instituição registada com este NUIT.';
  end if;

  insert into public.instituicoes (nome, nuit, nr_registo_bm, contacto, morada, configuracoes)
  values (
    p_nome_instituicao,
    p_nuit,
    p_nr_registo_bm,
    nullif(btrim(p_contacto), ''),
    nullif(btrim(p_morada), ''),
    jsonb_build_object(
      -- novos dispositivos de utilizadores não-admin ficam pendentes de aprovação
      'aprovacao_dispositivos', false
    )
  )
  returning id into v_instituicao_id;

  insert into public.perfis (user_id, instituicao_id, nome, papel)
  values (v_user_id, v_instituicao_id, p_nome_admin, 'admin');

  return v_instituicao_id;
end;
$$;

revoke all on function public.concluir_registo_instituicao(text, text, text, text, text, text) from public, anon;
grant execute on function public.concluir_registo_instituicao(text, text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Avisos de trial (30, 15, 5, 3 e 1 dias restantes) e expiração
-- -----------------------------------------------------------------------------

-- Dias restantes contados em datas de Maputo (o dia do fim conta como 0)
create or replace function private.dias_restantes_trial(p_trial_fim timestamptz, p_agora timestamptz default now())
returns integer
language sql
stable
set search_path = ''
as $$
  select ((p_trial_fim at time zone 'Africa/Maputo')::date - (p_agora at time zone 'Africa/Maputo')::date);
$$;

create or replace function private.gerar_avisos_licenca(p_agora timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inseridos integer;
begin
  -- Aviso na app (o banner lê avisos_licenca). Email/SMS: TODO(confirmar) fornecedor.
  insert into public.avisos_licenca (licenca_id, instituicao_id, dias_restantes, canal, enviado_em)
  select l.id, l.instituicao_id, private.dias_restantes_trial(l.trial_fim, p_agora), 'app', p_agora
  from public.licencas l
  join public.instituicoes i on i.id = l.instituicao_id
  where l.estado = 'trial'
    and i.estado = 'activa'
    and private.dias_restantes_trial(l.trial_fim, p_agora) in (30, 15, 5, 3, 1)
  on conflict (licenca_id, dias_restantes, canal) do nothing;

  get diagnostics v_inseridos = row_count;

  -- Trial terminado: bloqueia novas operações (licenca_activa() já o faz pela data;
  -- o estado fica coerente para relatórios e Super Admin)
  update public.licencas l
     set estado = 'expirada'
   where l.estado = 'trial'
     and l.trial_fim <= p_agora;

  return v_inseridos;
end;
$$;

revoke all on function private.dias_restantes_trial(timestamptz, timestamptz) from public;
revoke all on function private.gerar_avisos_licenca(timestamptz) from public;

-- Agendamento diário às 03:00 UTC (05:00 em Maputo)
create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname = 'phakiti_avisos_licenca';

select cron.schedule(
  'phakiti_avisos_licenca',
  '0 3 * * *',
  $$ select private.gerar_avisos_licenca(); $$
);
