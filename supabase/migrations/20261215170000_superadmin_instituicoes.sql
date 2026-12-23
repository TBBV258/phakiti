-- =============================================================================
-- Phakiti - painel Super Admin: gestão das instituições (empresas) e licenças
-- As funções são security definer e recusam quem não for super_admin activo.
-- Só devolvem totais por instituição: o super_admin não lê dados de clientes.
-- =============================================================================

create or replace function public.sa_instituicoes()
returns table (
  id                  uuid,
  nome                text,
  nuit                text,
  nr_registo_bm       text,
  morada              text,
  contacto            text,
  estado              public.estado_instituicao,
  criado_em           timestamptz,
  utilizadores        bigint,
  utilizadores_activos bigint,
  clientes            bigint,
  emprestimos_activos bigint,
  capital_activo      numeric,
  licencas_trial      bigint,
  licencas_activas    bigint,
  licencas_inactivas  bigint,
  proximo_fim_licenca timestamptz,
  ultimo_acesso       timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.e_super_admin() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;

  return query
  select
    i.id, i.nome, i.nuit, i.nr_registo_bm, i.morada, i.contacto, i.estado, i.criado_em,
    (select count(*) from public.perfis p where p.instituicao_id = i.id),
    (select count(*) from public.perfis p where p.instituicao_id = i.id and p.activo),
    (select count(*) from public.clientes c where c.instituicao_id = i.id),
    (select count(*) from public.emprestimos e where e.instituicao_id = i.id and e.estado = 'activo'),
    coalesce((select sum(e.valor_principal) from public.emprestimos e
              where e.instituicao_id = i.id and e.estado = 'activo'), 0),
    (select count(*) from public.licencas l where l.instituicao_id = i.id and l.estado = 'trial'),
    (select count(*) from public.licencas l where l.instituicao_id = i.id and l.estado = 'activa'),
    (select count(*) from public.licencas l where l.instituicao_id = i.id and l.estado in ('expirada', 'suspensa')),
    (select min(case when l.estado = 'trial' then l.trial_fim else l.fim end)
       from public.licencas l
       where l.instituicao_id = i.id and l.estado in ('trial', 'activa')),
    (select max(d.ultimo_acesso) from public.dispositivos d where d.instituicao_id = i.id)
  from public.instituicoes i
  order by i.criado_em desc;
end;
$$;

-- Suspender, reactivar ou encerrar uma instituição (fica na auditoria)
create or replace function public.sa_definir_estado_instituicao(
  p_instituicao_id uuid,
  p_estado public.estado_instituicao,
  p_motivo text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.e_super_admin() or not private.dispositivo_valido() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;
  if p_estado <> 'activa' and coalesce(btrim(p_motivo), '') = '' then
    raise exception 'Indique o motivo da suspensão ou do encerramento.';
  end if;

  update public.instituicoes
  set estado = p_estado,
      configuracoes = configuracoes || jsonb_build_object(
        'estado_motivo', nullif(btrim(p_motivo), ''),
        'estado_alterado_em', now()
      )
  where id = p_instituicao_id;
  if not found then raise exception 'Instituição não encontrada'; end if;
end;
$$;

-- Activar, prolongar ou suspender a licença de um utilizador
create or replace function public.sa_actualizar_licenca(
  p_licenca_id uuid,
  p_estado public.estado_licenca,
  p_fim timestamptz default null,
  p_trial_fim timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.e_super_admin() or not private.dispositivo_valido() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;
  if p_estado = 'activa' and p_fim is not null and p_fim <= now() then
    raise exception 'A data de fim de uma licença activa tem de estar no futuro.';
  end if;

  update public.licencas
  set estado = p_estado,
      fim = coalesce(p_fim, fim),
      trial_fim = coalesce(p_trial_fim, trial_fim)
  where id = p_licenca_id;
  if not found then raise exception 'Licença não encontrada'; end if;
end;
$$;

revoke all on function public.sa_instituicoes() from public, anon;
revoke all on function public.sa_definir_estado_instituicao(uuid, public.estado_instituicao, text) from public, anon;
revoke all on function public.sa_actualizar_licenca(uuid, public.estado_licenca, timestamptz, timestamptz) from public, anon;
grant execute on function public.sa_instituicoes() to authenticated;
grant execute on function public.sa_definir_estado_instituicao(uuid, public.estado_instituicao, text) to authenticated;
grant execute on function public.sa_actualizar_licenca(uuid, public.estado_licenca, timestamptz, timestamptz) to authenticated;
