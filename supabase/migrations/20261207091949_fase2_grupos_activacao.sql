-- =============================================================================
-- Phakiti — Fase 2 (continuação): trâmites para activar um grupo solidário
--
-- Um grupo só passa a "activo" com os trâmites cumpridos:
--   representante definido, número mínimo de membros (configuracoes.grupo_min_membros, default 3),
--   acta de constituição e termo de responsabilidade solidária carregados e verificados.
-- TODO(confirmar): número mínimo/máximo de membros e documentos exigidos (jurista / prática local).
-- =============================================================================

create or replace function private.validar_activacao_grupo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min     int;
  v_membros int;
begin
  if new.estado <> 'activo' or (tg_op = 'UPDATE' and old.estado = 'activo') then
    return new;
  end if;

  select coalesce(nullif(i.configuracoes ->> 'grupo_min_membros', '')::int, 3)
    into v_min
  from public.instituicoes i where i.id = new.instituicao_id;

  select count(*) into v_membros from public.grupo_membros m where m.grupo_id = new.id;

  if not exists (select 1 from public.grupo_membros m where m.grupo_id = new.id and m.papel = 'representante') then
    raise exception using errcode = 'P0001', message = 'Para activar o grupo defina um representante.';
  end if;
  if v_membros < v_min then
    raise exception using errcode = 'P0001',
      message = format('Para activar o grupo são precisos pelo menos %s membros (tem %s).', v_min, v_membros);
  end if;
  if not exists (select 1 from public.grupo_documentos d
                 where d.grupo_id = new.id and d.tipo = 'acta_constituicao' and d.verificado_em is not null) then
    raise exception using errcode = 'P0001', message = 'Para activar o grupo carregue e verifique a acta de constituição.';
  end if;
  if not exists (select 1 from public.grupo_documentos d
                 where d.grupo_id = new.id and d.tipo = 'termo_solidario' and d.verificado_em is not null) then
    raise exception using errcode = 'P0001', message = 'Para activar o grupo carregue e verifique o termo de responsabilidade solidária.';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_activacao_grupo() from public;

create trigger grupos_validar_activacao before insert or update of estado on public.grupos
  for each row execute function private.validar_activacao_grupo();

-- Um cliente inactivo/bloqueado não entra em grupos
create or replace function private.validar_membro_grupo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.clientes c where c.id = new.cliente_id and c.estado <> 'activo') then
    raise exception using errcode = 'P0001', message = 'Só clientes activos podem ser membros de um grupo.';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_membro_grupo() from public;

create trigger grupo_membros_validar before insert on public.grupo_membros
  for each row execute function private.validar_membro_grupo();
