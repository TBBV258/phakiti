-- =============================================================================
-- Phakiti - numeração dos empréstimos e resumo da carteira para o painel
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Numeração: EMP-<ano>-<sequência por instituição>, atribuída na aprovação.
-- TODO(confirmar): formato do número do contrato exigido pela instituição/BM.
-- -----------------------------------------------------------------------------

create table private.sequencias_emprestimo (
  instituicao_id uuid not null references public.instituicoes (id) on delete restrict,
  ano            integer not null,
  ultimo_numero  bigint not null default 0 check (ultimo_numero >= 0),
  primary key (instituicao_id, ano)
);
alter table private.sequencias_emprestimo enable row level security;
revoke all on table private.sequencias_emprestimo from public, anon, authenticated;

create or replace function private.numerar_emprestimo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ano integer;
  v_seq bigint;
begin
  if tg_op = 'INSERT' then
    -- o número nunca vem do cliente
    new.numero := null;
    return new;
  end if;

  if old.numero is not null and new.numero is distinct from old.numero then
    raise exception 'O número do empréstimo não pode ser alterado';
  end if;

  if new.numero is null
     and new.estado in ('aprovado', 'desembolsado', 'activo', 'liquidado') then
    v_ano := extract(year from coalesce(new.aprovado_em, now()))::integer;
    insert into private.sequencias_emprestimo (instituicao_id, ano, ultimo_numero)
      values (new.instituicao_id, v_ano, 1)
    on conflict (instituicao_id, ano) do update
      set ultimo_numero = private.sequencias_emprestimo.ultimo_numero + 1
    returning ultimo_numero into v_seq;
    new.numero := 'EMP-' || v_ano::text || '-' || lpad(v_seq::text, 5, '0');
  end if;
  return new;
end;
$$;
revoke all on function private.numerar_emprestimo() from public, anon, authenticated;

create trigger emprestimos_numerar before insert or update on public.emprestimos
  for each row execute function private.numerar_emprestimo();

-- Empréstimos já aprovados antes desta migração recebem número pela ordem de aprovação
do $$
declare
  r record;
begin
  for r in
    select id from public.emprestimos
    where numero is null and estado in ('aprovado', 'desembolsado', 'activo', 'liquidado')
    order by aprovado_em nulls last, criado_em
  loop
    update public.emprestimos set numero = null where id = r.id;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Resumo da carteira (painel de Início). security invoker: respeita o RLS.
-- Carteira activa = capital ainda em dívida dos empréstimos activos.
-- PAR 30 = capital em dívida dos empréstimos com prestação em atraso há mais de 30 dias.
-- TODO(confirmar): definição de PAR adoptada pela instituição (capital vs. saldo total).
-- -----------------------------------------------------------------------------

create or replace function public.resumo_carteira()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with pago as (
    select a.prestacao_id,
           sum(case when p.tipo = 'estorno' then -a.capital else a.capital end) as capital,
           sum(case when p.tipo = 'estorno' then -(a.capital + a.juros + a.mora)
                    else a.capital + a.juros + a.mora end) as total
    from public.pagamento_alocacoes a
    join public.pagamentos p on p.id = a.pagamento_id
    where p.estado in ('confirmado', 'estornado')
    group by a.prestacao_id
  ),
  prest as (
    select s.emprestimo_id,
           s.data_vencimento,
           greatest(s.capital - coalesce(pg.capital, 0), 0) as capital_aberto,
           greatest(s.total + s.mora_devida - coalesce(pg.total, 0), 0) as total_aberto
    from public.prestacoes s
    join public.emprestimos e on e.id = s.emprestimo_id and e.estado = 'activo'
    left join pago pg on pg.prestacao_id = s.id
  ),
  por_emprestimo as (
    select emprestimo_id,
           sum(capital_aberto) as capital_aberto,
           min(data_vencimento) filter (where total_aberto > 0) as mais_antiga_em_aberto
    from prest
    group by emprestimo_id
  ),
  desembolsos as (
    select to_char(date_trunc('month', desembolsado_em), 'YYYY-MM') as mes,
           sum(valor_principal) as valor,
           count(*) as quantidade
    from public.emprestimos
    where desembolsado_em >= date_trunc('month', now()) - interval '5 months'
    group by 1
  )
  select jsonb_build_object(
    'emprestimos_activos', (select count(*) from public.emprestimos where estado = 'activo'),
    'carteira_activa', coalesce((select sum(capital_aberto) from por_emprestimo), 0),
    'par30', coalesce((select sum(capital_aberto) from por_emprestimo
                       where mais_antiga_em_aberto < current_date - 30), 0),
    'desembolsos', coalesce((select jsonb_agg(jsonb_build_object(
                     'mes', mes, 'valor', valor, 'quantidade', quantidade) order by mes)
                   from desembolsos), '[]'::jsonb)
  );
$$;

revoke all on function public.resumo_carteira() from public, anon;
grant execute on function public.resumo_carteira() to authenticated;
