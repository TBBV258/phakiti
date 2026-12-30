-- Evolução mensal da carteira para os gráficos do painel e dos relatórios.
-- Para cada um dos últimos p_meses meses (o mês corrente conta até hoje),
-- reconstrói a situação no último dia do mês a partir das prestações e dos
-- pagamentos com data até esse dia:
--   carteira  capital em dívida dos empréstimos já desembolsados;
--   par30     capital em dívida dos empréstimos com uma prestação em aberto
--             vencida há mais de 30 dias;
--   recebido  pagamentos confirmados com data no mês (estornos descontados).
-- Corre com os privilégios de quem chama: as políticas RLS limitam tudo à
-- instituição do utilizador. A mora não entra nos totais (só a actual é
-- conhecida). Empréstimos abatidos saem a partir da data da última alteração.
create or replace function public.evolucao_carteira(p_meses integer default 12)
returns jsonb
language sql
stable
set search_path to ''
as $$
  with meses as (
    select m::date as inicio,
           least((m + interval '1 month - 1 day')::date, current_date) as fim
    from generate_series(
      date_trunc('month', current_date) - make_interval(months => least(greatest(p_meses, 1), 36) - 1),
      date_trunc('month', current_date),
      interval '1 month') as m
  ),
  aloc as (
    select a.prestacao_id, p.data_pagamento,
           case when p.tipo = 'estorno' then -1 else 1 end * a.capital as capital,
           case when p.tipo = 'estorno' then -1 else 1 end * (a.capital + a.juros) as total
    from public.pagamento_alocacoes a
    join public.pagamentos p on p.id = a.pagamento_id
    where p.estado in ('confirmado', 'estornado')
  ),
  prest_mes as (
    select m.fim, s.emprestimo_id, s.data_vencimento,
           greatest(s.capital - coalesce(sum(al.capital), 0), 0) as capital_aberto,
           greatest(s.capital + s.juros - coalesce(sum(al.total), 0), 0) as total_aberto
    from meses m
    join public.prestacoes s on s.criado_em::date <= m.fim
                            and (s.substituida_em is null or s.substituida_em::date > m.fim)
    join public.emprestimos e on e.id = s.emprestimo_id
                             and e.desembolsado_em::date <= m.fim
                             and e.estado not in ('cancelado', 'rejeitado')
                             and not (e.estado = 'abatido' and e.actualizado_em::date <= m.fim)
    left join aloc al on al.prestacao_id = s.id and al.data_pagamento <= m.fim
    group by m.fim, s.id, s.emprestimo_id, s.data_vencimento, s.capital, s.juros
  ),
  por_emp as (
    select fim, emprestimo_id,
           sum(capital_aberto) as capital_aberto,
           bool_or(total_aberto > 0 and data_vencimento < fim - 30) as em_par30
    from prest_mes
    group by fim, emprestimo_id
  ),
  recebido as (
    select date_trunc('month', p.data_pagamento)::date as inicio,
           sum(case when p.tipo = 'estorno' then -p.valor else p.valor end) as valor
    from public.pagamentos p
    where p.estado in ('confirmado', 'estornado')
      and p.data_pagamento >= (select min(inicio) from meses)
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'mes', to_char(m.inicio, 'YYYY-MM'),
           'carteira', coalesce(c.carteira, 0),
           'par30', coalesce(c.par30, 0),
           'recebido', coalesce(r.valor, 0)) order by m.inicio), '[]'::jsonb)
  from meses m
  left join (select fim, sum(capital_aberto) as carteira,
                    sum(capital_aberto) filter (where em_par30) as par30
             from por_emp group by fim) c on c.fim = m.fim
  left join recebido r on r.inicio = m.inicio;
$$;

revoke all on function public.evolucao_carteira(integer) from public, anon;
grant execute on function public.evolucao_carteira(integer) to authenticated;
