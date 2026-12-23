-- Fase 9: revisão de segurança antes da produção.
--
-- 1. As aprovações só podem ser gravadas pela função decidir_aprovacao (que verifica a alçada
--    e grava quem decidiu). Antes, quem tinha emprestimos.aprovar podia inserir directamente
--    um registo de aprovação com outro decisor ou acima da alçada.
-- 2. Limpeza de privilégios: estas cinco tabelas ainda tinham os privilégios por omissão
--    (incluindo para anon). O RLS já bloqueava o acesso, mas os privilégios ficam agora
--    iguais aos das outras tabelas: anon sem acesso; registos financeiros sem update/delete.

-- 1. Guarda das aprovações ------------------------------------------------------------------

create or replace function private.guardar_aprovacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('phakiti.fluxo_credito', true), '') <> '1' then
    raise exception 'As aprovações são registadas apenas pela decisão do pedido';
  end if;
  if new.decisao_por is distinct from auth.uid() then
    raise exception 'A aprovação tem de ser registada por quem decide';
  end if;
  return new;
end;
$$;

drop trigger if exists aprovacoes_guardar_fluxo on public.aprovacoes;
create trigger aprovacoes_guardar_fluxo
  before insert on public.aprovacoes
  for each row execute function private.guardar_aprovacao();

-- Igual à versão anterior, mas a marca do fluxo é ligada antes de gravar a aprovação.
create or replace function public.decidir_aprovacao(
  p_emprestimo_id uuid,
  p_decisao public.estado_aprovacao,
  p_observacoes text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_emprestimo public.emprestimos%rowtype;
  v_perfil public.perfis%rowtype;
  v_limite numeric;
begin
  select * into v_emprestimo from public.emprestimos where id = p_emprestimo_id for update;
  if not found then
    raise exception 'Empréstimo não encontrado';
  end if;
  if not private.pode_escrever(v_emprestimo.instituicao_id, 'emprestimos.aprovar') then
    raise exception 'Sem permissão para aprovar empréstimos';
  end if;
  if v_emprestimo.estado not in ('pedido', 'em_analise') then
    raise exception 'Só pedidos pendentes podem ser decididos';
  end if;

  select * into v_perfil from public.perfis
  where user_id = auth.uid() and instituicao_id = v_emprestimo.instituicao_id;
  if not found then
    raise exception 'Perfil não encontrado';
  end if;

  -- TODO(confirmar): alçadas por papel em instituicoes.configuracoes.limites_aprovacao
  if v_perfil.papel is distinct from 'admin' then
    select nullif(i.configuracoes -> 'limites_aprovacao' ->> v_perfil.papel::text, '')::numeric
      into v_limite
    from public.instituicoes i where i.id = v_emprestimo.instituicao_id;
    if v_limite is null or v_emprestimo.valor_principal > v_limite then
      raise exception 'Valor acima da alçada configurada para este utilizador';
    end if;
  end if;

  if p_decisao not in ('aprovado', 'rejeitado') then
    raise exception 'Decisão inválida';
  end if;

  perform set_config('phakiti.fluxo_credito', '1', true);

  insert into public.aprovacoes (
    instituicao_id, emprestimo_id, estado, decisao_por, decisao_em, observacoes, valor_avaliado
  ) values (
    v_emprestimo.instituicao_id, v_emprestimo.id, p_decisao, auth.uid(), now(),
    nullif(btrim(p_observacoes), ''), v_emprestimo.valor_principal
  );

  update public.emprestimos set
    estado = case when p_decisao = 'aprovado' then 'aprovado'::public.estado_emprestimo
                  else 'rejeitado'::public.estado_emprestimo end,
    aprovado_por = case when p_decisao = 'aprovado' then auth.uid() else null end,
    aprovado_em = case when p_decisao = 'aprovado' then now() else null end,
    aprovado_valor = case when p_decisao = 'aprovado' then v_emprestimo.valor_principal else null end,
    observacoes = coalesce(nullif(btrim(p_observacoes), ''), observacoes)
  where id = v_emprestimo.id;

  perform set_config('phakiti.fluxo_credito', '', true);
end;
$$;

-- 2. Privilégios -------------------------------------------------------------------------------

revoke all on public.aprovacoes, public.emprestimo_encargos, public.emprestimos,
              public.garantias, public.prestacoes from anon;

-- registos financeiros: só se acrescentam (append-only)
revoke update, delete, truncate, references, trigger
  on public.aprovacoes, public.prestacoes, public.emprestimo_encargos from authenticated;

-- emprestimo_encargos ainda não é usada pela aplicação: fica só de leitura até haver fluxo próprio
revoke insert on public.emprestimo_encargos from authenticated;

-- empréstimos e garantias nunca se apagam
revoke delete, truncate, references, trigger
  on public.emprestimos, public.garantias from authenticated;
