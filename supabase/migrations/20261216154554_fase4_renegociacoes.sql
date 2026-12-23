-- =============================================================================
-- Phakiti - Fase 4 (fim): renegociações
--
-- Tipos: prorrogação (adiar as prestações em aberto), reescalonamento (novo
-- prazo, mesma taxa), reestruturação (novo prazo e nova taxa), perdão parcial
-- e abate (o crédito sai da carteira activa).
--
-- Nada é apagado: as prestações em aberto ficam marcadas como substituídas e
-- a renegociação aprovada cria as prestações novas. Os pagamentos já feitos
-- continuam imputados às prestações onde foram registados.
--
-- TODO(confirmar): tipologias, critérios, efeitos legais e contabilísticos da
-- renegociação e do abate, e a capitalização de juros e mora vencidos, face ao
-- contrato e às normas do Banco de Moçambique.
-- =============================================================================

alter type public.estado_emprestimo add value if not exists 'abatido';

alter table public.renegociacoes
  add column if not exists nova_taxa_mensal numeric(9,6)
    check (nova_taxa_mensal is null or (nova_taxa_mensal >= 0 and nova_taxa_mensal <= 1)),
  add column if not exists valor_perdoado numeric(18,2)
    check (valor_perdoado is null or valor_perdoado > 0),
  add column if not exists saldo_antes numeric(18,2),
  add column if not exists saldo_depois numeric(18,2),
  add column if not exists observacoes_decisao text;

create index if not exists renegociacoes_emprestimo_idx
  on public.renegociacoes (instituicao_id, emprestimo_id, criado_em desc);
create unique index if not exists renegociacoes_uma_proposta_uidx
  on public.renegociacoes (emprestimo_id) where estado = 'proposta';

alter table public.prestacoes
  add column if not exists renegociacao_id uuid references public.renegociacoes (id),
  add column if not exists substituida_por uuid references public.renegociacoes (id),
  add column if not exists substituida_em timestamptz;

-- TODO(confirmar): segregação de funções. Por agora o admin e o gestor também
-- podem propor (numa instituição pequena o admin faz tudo).
insert into public.papeis_permissoes (papel, permissao) values
  ('admin', 'renegociacoes.propor'),
  ('gestor', 'renegociacoes.propor')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Valores em aberto de cada prestação em vigor (sem as substituídas)
-- -----------------------------------------------------------------------------
create or replace function private.prestacoes_em_aberto(p_emprestimo_id uuid)
returns table (
  prestacao_id uuid,
  numero integer,
  data_vencimento date,
  mora numeric,
  juros numeric,
  capital numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.numero, s.data_vencimento,
         greatest(s.mora_devida - coalesce(a.mora, 0), 0),
         greatest(s.juros - coalesce(a.juros, 0), 0),
         greatest(s.capital - coalesce(a.capital, 0), 0)
  from public.prestacoes s
  left join lateral (
    select
      sum(x.mora * case when p.tipo = 'normal' then 1 else -1 end) as mora,
      sum(x.juros * case when p.tipo = 'normal' then 1 else -1 end) as juros,
      sum(x.capital * case when p.tipo = 'normal' then 1 else -1 end) as capital
    from public.pagamento_alocacoes x
    join public.pagamentos p on p.id = x.pagamento_id
    where x.prestacao_id = s.id and p.estado in ('confirmado', 'estornado')
  ) a on true
  where s.emprestimo_id = p_emprestimo_id
    and s.substituida_em is null
  order by s.data_vencimento, s.numero;
$$;
revoke all on function private.prestacoes_em_aberto(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Propor
-- -----------------------------------------------------------------------------
create or replace function public.propor_renegociacao(
  p_id uuid,
  p_emprestimo_id uuid,
  p_tipo public.tipo_renegociacao,
  p_observacoes text,
  p_nova_data_primeiro_vencimento date default null,
  p_novo_prazo_prestacoes integer default null,
  p_nova_taxa_mensal numeric default null,
  p_valor_perdoado numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_emp public.emprestimos%rowtype;
  v_existente public.renegociacoes%rowtype;
  v_saldo numeric(18,2);
  v_proxima date;
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'renegociacoes.propor') then
    raise exception 'Sem permissão para propor renegociações.';
  end if;

  -- o id vem do cliente: repetir o pedido devolve a mesma proposta
  select * into v_existente from public.renegociacoes where id = p_id;
  if v_existente.id is not null then
    if v_existente.instituicao_id <> v_inst or v_existente.emprestimo_id <> p_emprestimo_id then
      raise exception 'Identificador de renegociação já usado.';
    end if;
    return v_existente.id;
  end if;

  select * into v_emp from public.emprestimos
    where id = p_emprestimo_id and instituicao_id = v_inst
    for update;
  if v_emp.id is null then raise exception 'Empréstimo não encontrado.'; end if;
  if v_emp.estado <> 'activo' then
    raise exception 'Só empréstimos activos podem ser renegociados.';
  end if;
  if coalesce(btrim(p_observacoes), '') = '' then
    raise exception 'Explique o motivo da renegociação.';
  end if;
  if exists (select 1 from public.renegociacoes where emprestimo_id = v_emp.id and estado = 'proposta') then
    raise exception 'Já existe uma proposta de renegociação por decidir para este empréstimo.';
  end if;

  select coalesce(sum(o.mora + o.juros + o.capital), 0),
         min(o.data_vencimento) filter (where o.mora + o.juros + o.capital > 0)
    into v_saldo, v_proxima
  from private.prestacoes_em_aberto(v_emp.id) o;
  if v_saldo <= 0 then raise exception 'O empréstimo não tem valores em dívida.'; end if;

  if p_tipo = 'prorrogacao' then
    if p_nova_data_primeiro_vencimento is null or p_nova_data_primeiro_vencimento < current_date then
      raise exception 'Indique a nova data da próxima prestação (hoje ou depois).';
    end if;
    if p_nova_data_primeiro_vencimento <= v_proxima then
      raise exception 'A prorrogação tem de adiar a próxima prestação em aberto (vence a %).', to_char(v_proxima, 'DD/MM/YYYY');
    end if;
  elsif p_tipo in ('reescalonamento', 'reestruturacao') then
    if p_novo_prazo_prestacoes is null or p_novo_prazo_prestacoes < 1 or p_novo_prazo_prestacoes > 120 then
      raise exception 'Indique o novo número de prestações (1 a 120).';
    end if;
    if p_nova_data_primeiro_vencimento is not null and p_nova_data_primeiro_vencimento < current_date then
      raise exception 'A primeira prestação do novo plano não pode ficar no passado.';
    end if;
    if p_tipo = 'reestruturacao' and p_nova_taxa_mensal is null then
      raise exception 'Indique a nova taxa de juro mensal.';
    end if;
    if p_nova_taxa_mensal is not null and (p_nova_taxa_mensal < 0 or p_nova_taxa_mensal > 1) then
      raise exception 'Taxa de juro inválida.';
    end if;
  elsif p_tipo = 'perdao_parcial' then
    if p_valor_perdoado is null or p_valor_perdoado <= 0 or p_valor_perdoado <> round(p_valor_perdoado, 2) then
      raise exception 'Indique o valor a perdoar (positivo, até duas casas decimais).';
    end if;
    if p_valor_perdoado > v_saldo then
      raise exception 'O perdão não pode ser maior que o valor em dívida (% MT).', v_saldo;
    end if;
  end if;

  insert into public.renegociacoes (
    id, instituicao_id, emprestimo_id, tipo, estado, observacoes,
    nova_data_primeiro_vencimento, novo_prazo_prestacoes, nova_taxa_mensal,
    valor_perdoado, saldo_antes
  ) values (
    p_id, v_inst, v_emp.id, p_tipo, 'proposta', btrim(p_observacoes),
    case when p_tipo in ('prorrogacao', 'reescalonamento', 'reestruturacao') then p_nova_data_primeiro_vencimento end,
    case when p_tipo in ('reescalonamento', 'reestruturacao') then p_novo_prazo_prestacoes end,
    case when p_tipo = 'reestruturacao' then p_nova_taxa_mensal end,
    case when p_tipo = 'perdao_parcial' then p_valor_perdoado end,
    v_saldo
  );
  return p_id;
end;
$$;
revoke all on function public.propor_renegociacao(uuid, uuid, public.tipo_renegociacao, text, date, integer, numeric, numeric) from public, anon;
grant execute on function public.propor_renegociacao(uuid, uuid, public.tipo_renegociacao, text, date, integer, numeric, numeric) to authenticated;

-- -----------------------------------------------------------------------------
-- Decidir (aprovar aplica a renegociação ao plano)
-- -----------------------------------------------------------------------------
create or replace function public.decidir_renegociacao(
  p_renegociacao_id uuid,
  p_decisao public.estado_renegociacao,
  p_observacoes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_ren public.renegociacoes%rowtype;
  v_emp public.emprestimos%rowtype;
  v_p record;
  v_item jsonb;
  v_plano jsonb;
  v_max integer;
  v_resto numeric(18,2);
  v_m numeric(18,2);
  v_j numeric(18,2);
  v_c numeric(18,2);
  v_desloc integer;
  v_base numeric(18,2);
  v_depois numeric(18,2);
  v_proxima date;
  v_dias integer;
  v_periodicidade text;
begin
  select * into v_ren from public.renegociacoes
    where id = p_renegociacao_id and instituicao_id = v_inst
    for update;
  if v_ren.id is null then raise exception 'Renegociação não encontrada.'; end if;
  if auth.uid() is null or not private.pode_escrever(
       v_inst, case when v_ren.tipo = 'abate' then 'abates.aprovar' else 'renegociacoes.aprovar' end) then
    raise exception 'Sem permissão para decidir esta renegociação.';
  end if;
  if v_ren.estado <> 'proposta' then raise exception 'Esta renegociação já foi decidida.'; end if;
  if p_decisao not in ('aprovada', 'rejeitada') then raise exception 'Decisão inválida.'; end if;

  if p_decisao = 'rejeitada' then
    if coalesce(btrim(p_observacoes), '') = '' then
      raise exception 'Indique o motivo da rejeição.';
    end if;
    update public.renegociacoes
      set estado = 'rejeitada', decidido_por = auth.uid(), decidido_em = now(),
          observacoes_decisao = btrim(p_observacoes)
      where id = v_ren.id;
    return;
  end if;

  select * into v_emp from public.emprestimos
    where id = v_ren.emprestimo_id and instituicao_id = v_inst
    for update;
  if v_emp.estado <> 'activo' then raise exception 'O empréstimo já não está activo.'; end if;

  perform 1 from public.prestacoes where emprestimo_id = v_emp.id for update;
  select coalesce(max(numero), 0) into v_max from public.prestacoes where emprestimo_id = v_emp.id;

  perform set_config('phakiti.fluxo_credito', '1', true);

  if v_ren.tipo = 'abate' then
    update public.emprestimos set estado = 'abatido' where id = v_emp.id;

  elsif v_ren.tipo in ('prorrogacao', 'perdao_parcial') then
    v_resto := coalesce(v_ren.valor_perdoado, 0);
    v_desloc := 0;
    if v_ren.tipo = 'prorrogacao' then
      select min(o.data_vencimento) into v_proxima
        from private.prestacoes_em_aberto(v_emp.id) o
        where o.mora + o.juros + o.capital > 0;
      v_desloc := v_ren.nova_data_primeiro_vencimento - v_proxima;
      if v_desloc <= 0 then
        raise exception 'A nova data já não adia a próxima prestação em aberto.';
      end if;
    end if;

    -- perdão: mora → juros → capital, da prestação mais antiga para a mais recente
    for v_p in
      select * from private.prestacoes_em_aberto(v_emp.id) o where o.mora + o.juros + o.capital > 0
    loop
      v_m := least(v_resto, v_p.mora);    v_resto := v_resto - v_m;
      v_j := least(v_resto, v_p.juros);   v_resto := v_resto - v_j;
      v_c := least(v_resto, v_p.capital); v_resto := v_resto - v_c;
      continue when v_desloc = 0 and v_m + v_j + v_c = 0;

      update public.prestacoes
        set substituida_por = v_ren.id, substituida_em = now()
        where id = v_p.prestacao_id;
      if (v_p.mora - v_m) + (v_p.juros - v_j) + (v_p.capital - v_c) > 0 then
        v_max := v_max + 1;
        insert into public.prestacoes (
          instituicao_id, emprestimo_id, numero, data_vencimento,
          capital, juros, total, saldo, mora_devida, renegociacao_id
        ) values (
          v_inst, v_emp.id, v_max, v_p.data_vencimento + v_desloc,
          v_p.capital - v_c, v_p.juros - v_j, (v_p.capital - v_c) + (v_p.juros - v_j), 0,
          v_p.mora - v_m, v_ren.id
        );
      end if;
    end loop;

  else
    -- reescalonamento / reestruturação: novo plano sobre o capital em dívida
    -- mais os juros e a mora já vencidos e não pagos (capitalizados).
    select coalesce(sum(o.capital), 0)
           + coalesce(sum(o.juros + o.mora) filter (where o.data_vencimento < current_date), 0)
      into v_base
    from private.prestacoes_em_aberto(v_emp.id) o;
    if v_base <= 0 then raise exception 'Não há valores em dívida para reescalonar.'; end if;

    v_periodicidade := case when v_emp.periodicidade = 'unico' then 'mensal' else v_emp.periodicidade::text end;
    v_dias := case v_periodicidade when 'semanal' then 7 when 'quinzenal' then 14 else 30 end;
    v_plano := public.simular_emprestimo(
      v_base,
      coalesce(v_ren.nova_taxa_mensal, v_emp.taxa_mensal),
      v_ren.novo_prazo_prestacoes,
      v_emp.metodo_amortizacao::text,
      v_periodicidade,
      coalesce(v_ren.nova_data_primeiro_vencimento, current_date + v_dias)
    );

    update public.prestacoes s
      set substituida_por = v_ren.id, substituida_em = now()
      where s.id in (
        select o.prestacao_id from private.prestacoes_em_aberto(v_emp.id) o
        where o.mora + o.juros + o.capital > 0
      );

    for v_item in select * from jsonb_array_elements(v_plano -> 'prestacoes') loop
      v_max := v_max + 1;
      insert into public.prestacoes (
        instituicao_id, emprestimo_id, numero, data_vencimento,
        capital, juros, total, saldo, renegociacao_id
      ) values (
        v_inst, v_emp.id, v_max, (v_item ->> 'data_vencimento')::date,
        (v_item ->> 'capital')::numeric, (v_item ->> 'juros')::numeric,
        (v_item ->> 'total')::numeric, 0, v_ren.id
      );
    end loop;
  end if;

  -- saldo de capital depois de cada prestação nova
  update public.prestacoes s
    set saldo = coalesce((
      select sum(o.capital) from private.prestacoes_em_aberto(v_emp.id) o
      where (o.data_vencimento, o.numero) > (s.data_vencimento, s.numero)
    ), 0)
    where s.renegociacao_id = v_ren.id;

  if v_ren.tipo = 'abate' then
    v_depois := 0;
  else
    select coalesce(sum(o.mora + o.juros + o.capital), 0) into v_depois
      from private.prestacoes_em_aberto(v_emp.id) o;
    if v_depois = 0 then
      update public.emprestimos set estado = 'liquidado' where id = v_emp.id;
    end if;
  end if;
  perform set_config('phakiti.fluxo_credito', '', true);

  update public.renegociacoes
    set estado = 'aprovada', decidido_por = auth.uid(), decidido_em = now(),
        observacoes_decisao = nullif(btrim(p_observacoes), ''), saldo_depois = v_depois
    where id = v_ren.id;
end;
$$;
revoke all on function public.decidir_renegociacao(uuid, public.estado_renegociacao, text) from public, anon;
grant execute on function public.decidir_renegociacao(uuid, public.estado_renegociacao, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Pagamentos e carteira passam a ignorar as prestações substituídas
-- -----------------------------------------------------------------------------

create or replace function public.confirmar_pagamento(p_pagamento_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pag public.pagamentos%rowtype;
  v_prestacao public.prestacoes%rowtype;
  v_emprestimo public.emprestimos%rowtype;
  v_restante numeric(18,2);
  v_mora_restante numeric(18,2);
  v_juros_restantes numeric(18,2);
  v_capital_restante numeric(18,2);
  v_mora numeric(18,2);
  v_juros numeric(18,2);
  v_capital numeric(18,2);
  v_aplicado numeric(18,2);
  v_numero bigint;
  v_saldo_em_aberto numeric(18,2);
begin
  select * into v_pag from public.pagamentos
    where id = p_pagamento_id and instituicao_id = private.auth_instituicao_id()
    for update;
  if v_pag.id is null then raise exception 'Pagamento não encontrado.'; end if;
  if auth.uid() is null or not private.pode_escrever(v_pag.instituicao_id, 'pagamentos.confirmar') then
    raise exception 'Sem permissão para confirmar pagamentos.';
  end if;
  if v_pag.tipo <> 'normal' then raise exception 'Só pagamentos normais podem ser confirmados.'; end if;
  if v_pag.estado <> 'pendente' then raise exception 'O pagamento já foi processado.'; end if;

  select * into v_emprestimo from public.emprestimos
    where id = v_pag.emprestimo_id and instituicao_id = v_pag.instituicao_id
    for update;
  if v_emprestimo.id is null or v_emprestimo.estado <> 'activo' then
    raise exception 'O empréstimo já não aceita pagamentos.';
  end if;
  if not exists (
    select 1 from public.prestacoes
    where emprestimo_id = v_pag.emprestimo_id
      and instituicao_id = v_pag.instituicao_id
  ) then
    raise exception 'O empréstimo não tem plano de prestações.';
  end if;

  -- TODO(confirmar): ordem de imputação (mora → juros → capital, prestação mais antiga primeiro)
  -- deve ser validada face ao contrato e às normas do Banco de Moçambique.
  v_restante := v_pag.valor;
  for v_prestacao in
    select * from public.prestacoes
      where emprestimo_id = v_pag.emprestimo_id
      and instituicao_id = v_pag.instituicao_id
      and substituida_em is null
      order by data_vencimento, numero
      for update
  loop
    exit when v_restante <= 0;
    select
      greatest(v_prestacao.mora_devida - coalesce(sum(a.mora * case when p.tipo = 'normal' then 1 else -1 end), 0), 0),
      greatest(v_prestacao.juros - coalesce(sum(a.juros * case when p.tipo = 'normal' then 1 else -1 end), 0), 0),
      greatest(v_prestacao.capital - coalesce(sum(a.capital * case when p.tipo = 'normal' then 1 else -1 end), 0), 0)
    into v_mora_restante, v_juros_restantes, v_capital_restante
    from public.pagamento_alocacoes a
    join public.pagamentos p on p.id = a.pagamento_id
    where a.prestacao_id = v_prestacao.id
      and p.estado in ('confirmado', 'estornado');

    v_mora := least(v_restante, v_mora_restante);
    v_restante := v_restante - v_mora;
    v_juros := least(v_restante, v_juros_restantes);
    v_restante := v_restante - v_juros;
    v_capital := least(v_restante, v_capital_restante);
    v_restante := v_restante - v_capital;
    v_aplicado := v_mora + v_juros + v_capital;

    if v_aplicado > 0 then
      insert into public.pagamento_alocacoes (
        instituicao_id, pagamento_id, prestacao_id, mora, juros, capital
      ) values (
        v_pag.instituicao_id, v_pag.id, v_prestacao.id, v_mora, v_juros, v_capital
      );
    end if;
  end loop;

  if v_restante > 0 then
    raise exception 'O valor excede o saldo em aberto do empréstimo.';
  end if;

  update public.pagamentos set
    estado = 'confirmado',
    confirmado_por = auth.uid(),
    confirmado_em = now()
    where id = v_pag.id;

  select coalesce(sum(
    greatest(s.mora_devida - coalesce(a.mora, 0), 0)
    + greatest(s.juros - coalesce(a.juros, 0), 0)
    + greatest(s.capital - coalesce(a.capital, 0), 0)
  ), 0)
  into v_saldo_em_aberto
  from public.prestacoes s
  left join lateral (
    select
      coalesce(sum(x.mora * case when p.tipo = 'normal' then 1 else -1 end), 0) as mora,
      coalesce(sum(x.juros * case when p.tipo = 'normal' then 1 else -1 end), 0) as juros,
      coalesce(sum(x.capital * case when p.tipo = 'normal' then 1 else -1 end), 0) as capital
    from public.pagamento_alocacoes x
    join public.pagamentos p on p.id = x.pagamento_id
    where x.prestacao_id = s.id and p.estado in ('confirmado', 'estornado')
  ) a on true
  where s.emprestimo_id = v_pag.emprestimo_id
    and s.instituicao_id = v_pag.instituicao_id
    and s.substituida_em is null;

  if v_saldo_em_aberto = 0 then
    perform set_config('phakiti.fluxo_credito', '1', true);
    update public.emprestimos set estado = 'liquidado'
      where id = v_pag.emprestimo_id;
    perform set_config('phakiti.fluxo_credito', '', true);
  end if;

  insert into private.sequencias_recibo (instituicao_id, ultimo_numero)
    values (v_pag.instituicao_id, 1)
  on conflict (instituicao_id) do update
    set ultimo_numero = private.sequencias_recibo.ultimo_numero + 1
  returning ultimo_numero into v_numero;
  insert into public.recibos (instituicao_id, pagamento_id, numero)
    values (v_pag.instituicao_id, v_pag.id, lpad(v_numero::text, 6, '0'));
  return v_pag.id;
end;
$$;
revoke all on function public.confirmar_pagamento(uuid) from public;
revoke all on function public.confirmar_pagamento(uuid) from anon;
grant execute on function public.confirmar_pagamento(uuid) to authenticated;

create or replace function public.estornar_pagamento(p_pagamento_id uuid, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pag public.pagamentos%rowtype;
  v_emprestimo public.emprestimos%rowtype;
  v_estorno uuid;
  v_alloc public.pagamento_alocacoes%rowtype;
begin
  select * into v_pag from public.pagamentos
    where id = p_pagamento_id
      and instituicao_id = private.auth_instituicao_id()
    for update;
  if v_pag.id is null or v_pag.tipo <> 'normal' or v_pag.estado <> 'confirmado' then
    raise exception 'Só pagamentos confirmados podem ser estornados.';
  end if;
  if auth.uid() is null or not private.pode_escrever(v_pag.instituicao_id, 'pagamentos.confirmar') then
    raise exception 'Sem permissão para estornar pagamentos.';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Indique o motivo do estorno.'; end if;
  if exists (
    select 1 from public.pagamentos
    where pagamento_original_id = v_pag.id and tipo = 'estorno'
  ) then
    raise exception 'Este pagamento já foi estornado.';
  end if;
  if exists (
    select 1 from public.pagamento_alocacoes a
    join public.prestacoes s on s.id = a.prestacao_id
    where a.pagamento_id = v_pag.id and s.substituida_em is not null
  ) then
    raise exception 'Este pagamento foi imputado a prestações substituídas por uma renegociação e já não pode ser estornado.';
  end if;

  select * into v_emprestimo from public.emprestimos
    where id = v_pag.emprestimo_id
      and instituicao_id = v_pag.instituicao_id
    for update;
  if v_emprestimo.id is null then raise exception 'Empréstimo não encontrado.'; end if;

  insert into public.pagamentos (
    instituicao_id, emprestimo_id, tipo, estado, valor, data_pagamento,
    pagamento_original_id, motivo_estorno, chave_idempotencia, confirmado_por, confirmado_em
  ) values (
    v_pag.instituicao_id, v_pag.emprestimo_id, 'estorno', 'confirmado',
    v_pag.valor, current_date, v_pag.id, p_motivo,
    'estorno:' || v_pag.id::text, auth.uid(), now()
  ) returning id into v_estorno;

  for v_alloc in
    select * from public.pagamento_alocacoes where pagamento_id = v_pag.id
  loop
    insert into public.pagamento_alocacoes (
      instituicao_id, pagamento_id, prestacao_id, mora, juros, capital
    ) values (
      v_alloc.instituicao_id, v_estorno, v_alloc.prestacao_id,
      v_alloc.mora, v_alloc.juros, v_alloc.capital
    );
  end loop;
  update public.pagamentos set estado = 'estornado' where id = v_pag.id;
  if v_emprestimo.estado = 'liquidado' then
    perform set_config('phakiti.fluxo_credito', '1', true);
    update public.emprestimos set estado = 'activo'
      where id = v_pag.emprestimo_id;
    perform set_config('phakiti.fluxo_credito', '', true);
  end if;
  return v_estorno;
end;
$$;
revoke all on function public.estornar_pagamento(uuid,text) from public;
revoke all on function public.estornar_pagamento(uuid,text) from anon;
grant execute on function public.estornar_pagamento(uuid,text) to authenticated;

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
    where s.substituida_em is null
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
