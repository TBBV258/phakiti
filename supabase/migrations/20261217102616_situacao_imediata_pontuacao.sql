-- =============================================================================
-- Fase 5 (cont.): situação de crédito actualizada no momento e pontuação de risco
-- do cliente.
--
-- 1) private.calcular_situacao_credito passa a aceitar um empréstimo concreto.
-- 2) Gatilhos diferidos (correm no fim da transacção) recalculam a situação do
--    empréstimo quando um pagamento é confirmado/estornado, uma renegociação é
--    aprovada ou o empréstimo muda de estado — sem esperar pelo cálculo das 03:30.
-- 3) public.pontuacao_cliente / public.pontuacoes_clientes: pontuação 0–100 com
--    base no histórico do cliente na instituição. É uma metodologia interna de
--    apoio à decisão, não uma notação oficial.
--    TODO(confirmar): pesos e faixas com a política de crédito da instituição.
-- =============================================================================

drop function if exists private.calcular_situacao_credito(uuid);

-- -----------------------------------------------------------------------------
-- Cálculo diário: atrasos, mora, classe de risco e tarefas de cobrança
-- -----------------------------------------------------------------------------
create or replace function private.calcular_situacao_credito(
  p_instituicao_id uuid default null,
  p_emprestimo_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp record;
  v_p record;
  v_ap record;
  v_ac public.acordos_pagamento%rowtype;
  v_cfg jsonb;
  v_taxa numeric;
  v_carencia integer;
  v_l_atencao integer;
  v_l_risco integer;
  v_l_perda integer;
  v_dias integer;
  v_qtd integer;
  v_atraso numeric(18,2);
  v_capital numeric(18,2);
  v_mora numeric(18,2);
  v_mora_total numeric(18,2);
  v_calc numeric(18,2);
  v_novo numeric(18,2);
  v_proximo date;
  v_classe public.classe_risco_credito;
  v_pago numeric(18,2);
  v_exigido numeric(18,2);
  v_quebra date;
  v_total integer := 0;
begin
  for v_emp in
    select e.id, e.instituicao_id, e.valor_principal, i.configuracoes -> 'cobranca' as cfg
    from public.emprestimos e
    join public.instituicoes i on i.id = e.instituicao_id
    where e.estado = 'activo'
      and (p_instituicao_id is null or e.instituicao_id = p_instituicao_id)
      and (p_emprestimo_id is null or e.id = p_emprestimo_id)
  loop
    v_cfg := coalesce(v_emp.cfg, '{}'::jsonb);
    -- taxa anual de mora, nunca acima de 2% (Aviso n.º 8/GBM/2021)
    begin
      v_taxa := least(greatest(coalesce(nullif(v_cfg ->> 'taxa_mora_anual', '')::numeric, 0), 0), 0.02);
    exception when others then
      v_taxa := 0;
    end;
    v_carencia := private.cfg_inteiro(v_cfg, 'dias_carencia', 0, 0, 30);
    v_l_atencao := private.cfg_inteiro(v_cfg, 'limiar_atencao', 1, 1, 365);
    v_l_risco := private.cfg_inteiro(v_cfg, 'limiar_risco', 31, 1, 730);
    v_l_perda := private.cfg_inteiro(v_cfg, 'limiar_perda', 91, 1, 1095);

    select * into v_ac from public.acordos_pagamento
      where emprestimo_id = v_emp.id and estado = 'activo';

    -- mora: K = PV × TJM × d / 365, só cresce, e o total do crédito não passa do capital concedido
    if v_taxa > 0 and not coalesce(v_ac.suspender_mora, false) then
      select coalesce(sum(mora_devida), 0) into v_mora_total
        from public.prestacoes where emprestimo_id = v_emp.id;
      for v_p in
        select o.prestacao_id, o.data_vencimento, o.capital, o.juros, s.mora_devida
        from private.prestacoes_em_aberto(v_emp.id) o
        join public.prestacoes s on s.id = o.prestacao_id
        where o.capital + o.juros > 0
          and current_date - o.data_vencimento > v_carencia
      loop
        v_calc := round((v_p.capital + v_p.juros) * v_taxa * (current_date - v_p.data_vencimento) / 365, 2);
        v_novo := least(v_calc, v_p.mora_devida + greatest(v_emp.valor_principal - v_mora_total, 0));
        if v_novo > v_p.mora_devida then
          update public.prestacoes set mora_devida = v_novo where id = v_p.prestacao_id;
          v_mora_total := v_mora_total + (v_novo - v_p.mora_devida);
        end if;
      end loop;
    end if;

    select
      coalesce(max(current_date - o.data_vencimento)
               filter (where o.data_vencimento < current_date and o.mora + o.juros + o.capital > 0), 0),
      count(*) filter (where o.data_vencimento < current_date and o.mora + o.juros + o.capital > 0),
      coalesce(sum(o.mora + o.juros + o.capital) filter (where o.data_vencimento < current_date), 0),
      coalesce(sum(o.capital), 0),
      coalesce(sum(o.mora), 0),
      min(o.data_vencimento) filter (where o.data_vencimento >= current_date and o.mora + o.juros + o.capital > 0)
    into v_dias, v_qtd, v_atraso, v_capital, v_mora, v_proximo
    from private.prestacoes_em_aberto(v_emp.id) o;

    v_classe := (case
      when v_dias >= v_l_perda then 'perda'
      when v_dias >= v_l_risco then 'risco'
      when v_dias >= v_l_atencao then 'atencao'
      else 'normal'
    end)::public.classe_risco_credito;

    insert into public.situacao_credito as sc (
      emprestimo_id, instituicao_id, dias_atraso, prestacoes_em_atraso, valor_em_atraso,
      capital_em_divida, mora_em_divida, proximo_vencimento, classe_risco, actualizado_em
    ) values (
      v_emp.id, v_emp.instituicao_id, v_dias, v_qtd, v_atraso,
      v_capital, v_mora, v_proximo, v_classe, now()
    )
    on conflict (emprestimo_id) do update set
      dias_atraso = excluded.dias_atraso,
      prestacoes_em_atraso = excluded.prestacoes_em_atraso,
      valor_em_atraso = excluded.valor_em_atraso,
      capital_em_divida = excluded.capital_em_divida,
      mora_em_divida = excluded.mora_em_divida,
      proximo_vencimento = excluded.proximo_vencimento,
      classe_risco = excluded.classe_risco,
      actualizado_em = excluded.actualizado_em;

    -- acordo activo: pago desde o início contra o exigido (prestações do acordo +
    -- prestações normais que venceram depois de o acordo nascer)
    if v_ac.id is not null then
      v_pago := private.pago_liquido(v_emp.id) - v_ac.pago_antes;
      v_quebra := null;
      for v_ap in
        select a.data_vencimento from public.acordo_prestacoes a
        where a.acordo_id = v_ac.id and a.data_vencimento + v_ac.dias_tolerancia < current_date
        order by a.data_vencimento, a.numero
      loop
        select coalesce(sum(a.valor), 0) into v_exigido
          from public.acordo_prestacoes a
          where a.acordo_id = v_ac.id and a.data_vencimento <= v_ap.data_vencimento;
        v_exigido := v_exigido + coalesce((
          select sum(s.total) from public.prestacoes s
          where s.emprestimo_id = v_emp.id and s.substituida_em is null
            and s.data_vencimento > v_ac.criado_em::date
            and s.data_vencimento <= v_ap.data_vencimento), 0);
        if v_pago < v_exigido then
          v_quebra := v_ap.data_vencimento;
          exit;
        end if;
      end loop;

      select coalesce(sum(a.valor), 0) into v_exigido
        from public.acordo_prestacoes a
        where a.acordo_id = v_ac.id and a.data_vencimento <= current_date;
      v_exigido := v_exigido + coalesce((
        select sum(s.total) from public.prestacoes s
        where s.emprestimo_id = v_emp.id and s.substituida_em is null
          and s.data_vencimento > v_ac.criado_em::date
          and s.data_vencimento <= current_date), 0);

      if v_quebra is not null then
        update public.acordos_pagamento
          set estado = 'incumprido', fechado_em = now(), valor_pago = v_pago,
              exigido_ate_hoje = v_exigido, proxima_data = null, actualizado_em = now(),
              motivo_fecho = 'Pagamento de ' || to_char(v_quebra, 'DD/MM/YYYY') || ' não cumprido'
          where id = v_ac.id;
        update public.cobrancas set proxima_accao = current_date
          where emprestimo_id = v_emp.id and estado in ('aberta', 'em_curso');
      elsif v_dias = 0 and v_pago >= v_ac.valor_acordado then
        update public.acordos_pagamento
          set estado = 'cumprido', fechado_em = now(), valor_pago = v_pago,
              exigido_ate_hoje = v_exigido, proxima_data = null, actualizado_em = now(),
              motivo_fecho = 'Valor em atraso regularizado'
          where id = v_ac.id;
      else
        update public.acordos_pagamento
          set valor_pago = v_pago, exigido_ate_hoje = v_exigido, actualizado_em = now(),
              proxima_data = (select min(a.data_vencimento) from public.acordo_prestacoes a
                              where a.acordo_id = v_ac.id and a.data_vencimento >= current_date)
          where id = v_ac.id;
      end if;
    end if;

    if v_dias > 0 then
      insert into public.cobrancas (instituicao_id, emprestimo_id, dias_atraso_inicial, valor_em_atraso_inicial, proxima_accao)
      values (v_emp.instituicao_id, v_emp.id, v_dias, v_atraso, current_date)
      on conflict (emprestimo_id) where estado in ('aberta', 'em_curso') do nothing;
    else
      update public.cobrancas
        set estado = 'resolvida', fechada_em = now(), motivo_fecho = 'Atraso regularizado'
        where emprestimo_id = v_emp.id and estado in ('aberta', 'em_curso')
          and not exists (select 1 from public.acordos_pagamento a
                          where a.emprestimo_id = v_emp.id and a.estado = 'activo');
    end if;
    v_total := v_total + 1;
  end loop;

  -- empréstimos que deixaram de estar activos (liquidados, abatidos)
  update public.situacao_credito sc
    set dias_atraso = 0, prestacoes_em_atraso = 0, valor_em_atraso = 0,
        capital_em_divida = 0, mora_em_divida = 0, proximo_vencimento = null,
        classe_risco = 'normal', actualizado_em = now()
    from public.emprestimos e
    where e.id = sc.emprestimo_id and e.estado <> 'activo'
      and (p_instituicao_id is null or sc.instituicao_id = p_instituicao_id)
      and (p_emprestimo_id is null or sc.emprestimo_id = p_emprestimo_id)
      and (sc.dias_atraso > 0 or sc.capital_em_divida > 0);
  update public.acordos_pagamento a
    set estado = case when e.estado = 'liquidado' then 'cumprido'::public.estado_acordo
                      else 'cancelado'::public.estado_acordo end,
        fechado_em = now(), proxima_data = null, actualizado_em = now(),
        motivo_fecho = case when e.estado = 'liquidado' then 'Empréstimo liquidado'
                            else 'Empréstimo ' || e.estado::text end
    from public.emprestimos e
    where e.id = a.emprestimo_id and e.estado <> 'activo' and a.estado = 'activo'
      and (p_instituicao_id is null or a.instituicao_id = p_instituicao_id)
      and (p_emprestimo_id is null or a.emprestimo_id = p_emprestimo_id);
  update public.cobrancas c
    set estado = case when e.estado = 'liquidado' then 'resolvida'::public.estado_cobranca
                      else 'cancelada'::public.estado_cobranca end,
        fechada_em = now(),
        motivo_fecho = case when e.estado = 'liquidado' then 'Empréstimo liquidado'
                            else 'Empréstimo ' || e.estado::text end
    from public.emprestimos e
    where e.id = c.emprestimo_id and e.estado <> 'activo'
      and c.estado in ('aberta', 'em_curso')
      and (p_instituicao_id is null or c.instituicao_id = p_instituicao_id)
      and (p_emprestimo_id is null or c.emprestimo_id = p_emprestimo_id);

  return v_total;
end;
$$;
revoke all on function private.calcular_situacao_credito(uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Recalcular a situação do empréstimo no fim da transacção que o alterou
-- -----------------------------------------------------------------------------
create or replace function private.recalcular_situacao_gatilho()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emprestimo uuid;
begin
  if tg_table_name = 'emprestimos' then
    if tg_op = 'UPDATE' and old.estado is not distinct from new.estado then return null; end if;
    if new.estado::text not in ('activo', 'liquidado', 'abatido', 'cancelado') then return null; end if;
    v_emprestimo := new.id;
  elsif tg_table_name = 'pagamentos' then
    if new.estado::text = 'pendente' then return null; end if;
    if tg_op = 'UPDATE' and old.estado is not distinct from new.estado then return null; end if;
    v_emprestimo := new.emprestimo_id;
  elsif tg_table_name = 'renegociacoes' then
    if new.estado::text <> 'aprovada' then return null; end if;
    if tg_op = 'UPDATE' and old.estado is not distinct from new.estado then return null; end if;
    v_emprestimo := new.emprestimo_id;
  else
    return null;
  end if;

  perform private.calcular_situacao_credito(new.instituicao_id, v_emprestimo);
  return null;
end;
$$;
revoke all on function private.recalcular_situacao_gatilho() from public, anon, authenticated;

drop trigger if exists pagamentos_recalcular_situacao on public.pagamentos;
create constraint trigger pagamentos_recalcular_situacao
  after insert or update of estado on public.pagamentos
  deferrable initially deferred
  for each row execute function private.recalcular_situacao_gatilho();

drop trigger if exists renegociacoes_recalcular_situacao on public.renegociacoes;
create constraint trigger renegociacoes_recalcular_situacao
  after update of estado on public.renegociacoes
  deferrable initially deferred
  for each row execute function private.recalcular_situacao_gatilho();

drop trigger if exists emprestimos_recalcular_situacao on public.emprestimos;
create constraint trigger emprestimos_recalcular_situacao
  after update of estado on public.emprestimos
  deferrable initially deferred
  for each row execute function private.recalcular_situacao_gatilho();

-- -----------------------------------------------------------------------------
-- Pontuação de risco do cliente (0–100; quanto mais alta, menor o risco)
--
--   Base 70 (60 quando ainda não há histórico de prestações vencidas)
--   + 5 por empréstimo liquidado (máx. +15)
--   + 3 por acordo de pagamento cumprido (máx. +6)
--   − até 30 pela proporção de prestações pagas depois do vencimento
--   − 10 / 30 / 50 se hoje está em atenção / risco / perda (limiares da instituição)
--   − 15 por acordo incumprido (máx. −30)
--   − 5 por prorrogação e − 10 por outra renegociação aprovada (máx. −25)
--   − 40 por empréstimo abatido
--
--   Faixas: A ≥ 80 (risco baixo) · B 60–79 (moderado) · C 40–59 (elevado) · D < 40 (muito elevado)
-- -----------------------------------------------------------------------------
create or replace function private.calcular_pontuacao_cliente(p_cliente_id uuid, p_instituicao_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg jsonb;
  v_l_atencao integer;
  v_l_risco integer;
  v_l_perda integer;
  v_liquidados integer;
  v_activos integer;
  v_abatidos integer;
  v_dias integer;
  v_vencidas integer;
  v_pagas_atraso integer;
  v_ac_cumpridos integer;
  v_ac_incumpridos integer;
  v_prorrogacoes integer;
  v_outras_reneg integer;
  v_pontos numeric := 70;
  v_p numeric;
  v_factores jsonb := '[]'::jsonb;
  v_final integer;
  v_banda text;
begin
  select coalesce(configuracoes -> 'cobranca', '{}'::jsonb) into v_cfg
    from public.instituicoes where id = p_instituicao_id;
  v_l_atencao := private.cfg_inteiro(v_cfg, 'limiar_atencao', 1, 1, 365);
  v_l_risco := private.cfg_inteiro(v_cfg, 'limiar_risco', 31, 1, 730);
  v_l_perda := private.cfg_inteiro(v_cfg, 'limiar_perda', 91, 1, 1095);

  select
    count(*) filter (where e.estado = 'liquidado'),
    count(*) filter (where e.estado = 'activo'),
    count(*) filter (where e.estado = 'abatido')
  into v_liquidados, v_activos, v_abatidos
  from public.emprestimos e
  where e.cliente_id = p_cliente_id and e.instituicao_id = p_instituicao_id;

  select coalesce(max(sc.dias_atraso), 0) into v_dias
    from public.situacao_credito sc
    join public.emprestimos e on e.id = sc.emprestimo_id
    where e.cliente_id = p_cliente_id and e.instituicao_id = p_instituicao_id and e.estado = 'activo';

  -- prestações que já venceram (as substituídas contam só se tiveram pagamentos)
  select count(*) into v_vencidas
    from public.prestacoes s
    join public.emprestimos e on e.id = s.emprestimo_id
    where e.cliente_id = p_cliente_id and e.instituicao_id = p_instituicao_id
      and s.data_vencimento < current_date
      and (s.substituida_em is null
           or exists (select 1 from public.pagamento_alocacoes a where a.prestacao_id = s.id));

  select count(distinct s.id) into v_pagas_atraso
    from public.prestacoes s
    join public.emprestimos e on e.id = s.emprestimo_id
    join public.pagamento_alocacoes a on a.prestacao_id = s.id
    join public.pagamentos p on p.id = a.pagamento_id
    where e.cliente_id = p_cliente_id and e.instituicao_id = p_instituicao_id
      and p.estado = 'confirmado'           -- os estornados ficam com estado 'estornado'
      and p.tipo::text <> 'estorno'         -- o lançamento de estorno não é um pagamento
      and p.data_pagamento > s.data_vencimento;

  select
    count(*) filter (where a.estado = 'cumprido'),
    count(*) filter (where a.estado = 'incumprido')
  into v_ac_cumpridos, v_ac_incumpridos
  from public.acordos_pagamento a
  join public.emprestimos e on e.id = a.emprestimo_id
  where e.cliente_id = p_cliente_id and e.instituicao_id = p_instituicao_id;

  select
    count(*) filter (where r.tipo::text = 'prorrogacao'),
    count(*) filter (where r.tipo::text not in ('prorrogacao', 'abate'))
  into v_prorrogacoes, v_outras_reneg
  from public.renegociacoes r
  join public.emprestimos e on e.id = r.emprestimo_id
  where e.cliente_id = p_cliente_id and e.instituicao_id = p_instituicao_id
    and r.estado = 'aprovada';

  if v_vencidas = 0 and v_liquidados = 0 then
    v_pontos := 60;
    v_factores := v_factores || jsonb_build_object('descricao', 'Sem histórico de prestações vencidas', 'pontos', -10);
  end if;

  if v_liquidados > 0 then
    v_p := least(v_liquidados * 5, 15);
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao', v_liquidados || ' empréstimo(s) liquidado(s)', 'pontos', v_p);
  end if;

  if v_ac_cumpridos > 0 then
    v_p := least(v_ac_cumpridos * 3, 6);
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao', v_ac_cumpridos || ' acordo(s) de pagamento cumprido(s)', 'pontos', v_p);
  end if;

  if v_vencidas > 0 and v_pagas_atraso > 0 then
    v_p := -round(30.0 * least(v_pagas_atraso, v_vencidas) / v_vencidas);
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao',
      v_pagas_atraso || ' de ' || v_vencidas || ' prestação(ões) paga(s) depois do vencimento', 'pontos', v_p);
  end if;

  if v_dias >= v_l_perda then
    v_p := -50;
  elsif v_dias >= v_l_risco then
    v_p := -30;
  elsif v_dias >= v_l_atencao then
    v_p := -10;
  else
    v_p := 0;
  end if;
  if v_p <> 0 then
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao', 'Em atraso há ' || v_dias || ' dia(s)', 'pontos', v_p);
  end if;

  if v_ac_incumpridos > 0 then
    v_p := -least(v_ac_incumpridos * 15, 30);
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao', v_ac_incumpridos || ' acordo(s) de pagamento incumprido(s)', 'pontos', v_p);
  end if;

  if v_prorrogacoes + v_outras_reneg > 0 then
    v_p := -least(v_prorrogacoes * 5 + v_outras_reneg * 10, 25);
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao',
      (v_prorrogacoes + v_outras_reneg) || ' renegociação(ões) aprovada(s)', 'pontos', v_p);
  end if;

  if v_abatidos > 0 then
    v_p := -40 * v_abatidos;
    v_pontos := v_pontos + v_p;
    v_factores := v_factores || jsonb_build_object('descricao', v_abatidos || ' empréstimo(s) abatido(s) ao activo', 'pontos', v_p);
  end if;

  v_final := greatest(0, least(100, round(v_pontos)))::integer;
  v_banda := case when v_final >= 80 then 'A' when v_final >= 60 then 'B' when v_final >= 40 then 'C' else 'D' end;

  return jsonb_build_object(
    'pontuacao', v_final,
    'banda', v_banda,
    'sem_historico', v_vencidas = 0 and v_liquidados = 0,
    'factores', v_factores,
    'dados', jsonb_build_object(
      'emprestimos_liquidados', v_liquidados,
      'emprestimos_activos', v_activos,
      'emprestimos_abatidos', v_abatidos,
      'dias_atraso_actual', v_dias,
      'prestacoes_vencidas', v_vencidas,
      'prestacoes_pagas_com_atraso', v_pagas_atraso,
      'acordos_cumpridos', v_ac_cumpridos,
      'acordos_incumpridos', v_ac_incumpridos,
      'renegociacoes_aprovadas', v_prorrogacoes + v_outras_reneg
    )
  );
end;
$$;
revoke all on function private.calcular_pontuacao_cliente(uuid, uuid) from public, anon, authenticated;

create or replace function public.pontuacao_cliente(p_cliente_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inst uuid;
begin
  select instituicao_id into v_inst from public.clientes where id = p_cliente_id;
  if v_inst is null or not private.pode_ler(v_inst, 'clientes.ler') then
    raise exception 'Cliente não encontrado ou sem permissão.';
  end if;
  return private.calcular_pontuacao_cliente(p_cliente_id, v_inst);
end;
$$;
revoke all on function public.pontuacao_cliente(uuid) from public, anon;
grant execute on function public.pontuacao_cliente(uuid) to authenticated;

-- todos os clientes da instituição (para listas e relatórios)
create or replace function public.pontuacoes_clientes()
returns table (cliente_id uuid, pontuacao integer, banda text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_c record;
  v_r jsonb;
begin
  if v_inst is null or not private.pode_ler(v_inst, 'clientes.ler') then
    raise exception 'Sem permissão para consultar clientes.';
  end if;
  for v_c in select c.id from public.clientes c where c.instituicao_id = v_inst loop
    v_r := private.calcular_pontuacao_cliente(v_c.id, v_inst);
    cliente_id := v_c.id;
    pontuacao := (v_r ->> 'pontuacao')::integer;
    banda := v_r ->> 'banda';
    return next;
  end loop;
end;
$$;
revoke all on function public.pontuacoes_clientes() from public, anon;
grant execute on function public.pontuacoes_clientes() to authenticated;
