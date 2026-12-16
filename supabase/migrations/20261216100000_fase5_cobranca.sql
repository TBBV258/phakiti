-- =============================================================================
-- Phakiti - Fase 5 (início): situação de crédito, mora, risco e cobrança
--
-- 1. situacao_credito: dias de atraso, valor em atraso e classe de risco de
--    cada empréstimo activo, recalculados todos os dias (pg_cron) ou a pedido.
-- 2. Mora: taxa mensal configurável por instituição. Por omissão é 0 (sem
--    mora) até a instituição a definir em configuracoes.cobranca.
-- 3. cobrancas: uma tarefa aberta por empréstimo em atraso; fecha sozinha
--    quando o atraso é regularizado.
-- 4. cobranca_contactos: histórico (só acrescenta) de chamadas, SMS,
--    WhatsApp e visitas, com promessas de pagamento.
--
-- Configuração (instituicoes.configuracoes -> 'cobranca'), toda opcional:
--   taxa_mora_mensal   ex.: 0.02 (2% ao mês sobre o valor em atraso)
--   dias_carencia      dias depois do vencimento antes de contar mora
--   limiar_atencao     dias de atraso a partir dos quais a classe é "atenção" (1)
--   limiar_risco       ... "risco"  (31)
--   limiar_perda       ... "perda"  (91)
-- TODO(confirmar): taxa máxima de mora permitida, regras de cálculo e classes
-- de risco exigidas pelo Banco de Moçambique (avisos de classificação de
-- crédito e provisões).
-- =============================================================================

create type public.classe_risco_credito as enum ('normal', 'atencao', 'risco', 'perda');
create type public.estado_cobranca as enum ('aberta', 'em_curso', 'resolvida', 'cancelada');
create type public.tipo_contacto_cobranca as enum ('chamada', 'sms', 'whatsapp', 'visita', 'email', 'outro');
create type public.resultado_contacto_cobranca as enum (
  'sem_resposta', 'promessa_pagamento', 'pagou', 'recusou', 'contacto_errado', 'outro'
);

create table public.situacao_credito (
  emprestimo_id         uuid primary key,
  instituicao_id        uuid not null references public.instituicoes (id),
  dias_atraso           integer not null default 0 check (dias_atraso >= 0),
  prestacoes_em_atraso  integer not null default 0 check (prestacoes_em_atraso >= 0),
  valor_em_atraso       numeric(18,2) not null default 0 check (valor_em_atraso >= 0),
  capital_em_divida     numeric(18,2) not null default 0 check (capital_em_divida >= 0),
  mora_em_divida        numeric(18,2) not null default 0 check (mora_em_divida >= 0),
  proximo_vencimento    date,
  classe_risco          public.classe_risco_credito not null default 'normal',
  actualizado_em        timestamptz not null default now(),
  foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict
);
create index situacao_credito_classe_idx on public.situacao_credito (instituicao_id, classe_risco);

create table public.cobrancas (
  id                        uuid primary key default gen_random_uuid(),
  instituicao_id            uuid not null default private.auth_instituicao_id()
                              references public.instituicoes (id),
  emprestimo_id             uuid not null,
  estado                    public.estado_cobranca not null default 'aberta',
  dias_atraso_inicial       integer not null default 0,
  valor_em_atraso_inicial   numeric(18,2) not null default 0,
  atribuida_a               uuid references auth.users (id) on delete set null,
  proxima_accao             date,
  aberta_em                 timestamptz not null default now(),
  fechada_em                timestamptz,
  motivo_fecho              text,
  constraint cobrancas_id_instituicao_uk unique (id, instituicao_id),
  constraint cobrancas_emprestimo_fk foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict
);
create unique index cobrancas_uma_aberta_uidx
  on public.cobrancas (emprestimo_id) where estado in ('aberta', 'em_curso');
create index cobrancas_instituicao_estado_idx on public.cobrancas (instituicao_id, estado);

create table public.cobranca_contactos (
  id              uuid primary key default gen_random_uuid(),
  instituicao_id  uuid not null default private.auth_instituicao_id()
                    references public.instituicoes (id),
  cobranca_id     uuid not null,
  tipo            public.tipo_contacto_cobranca not null,
  resultado       public.resultado_contacto_cobranca not null,
  nota            text,
  promessa_data   date,
  promessa_valor  numeric(18,2) check (promessa_valor is null or promessa_valor > 0),
  criado_por      uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em       timestamptz not null default now(),
  constraint cobranca_contactos_cobranca_fk foreign key (cobranca_id, instituicao_id)
    references public.cobrancas (id, instituicao_id) on delete restrict,
  constraint cobranca_contactos_promessa_ck check (
    resultado <> 'promessa_pagamento' or (promessa_data is not null and promessa_valor is not null)
  )
);
create index cobranca_contactos_cobranca_idx on public.cobranca_contactos (cobranca_id, criado_em desc);

create trigger cobrancas_auditoria after insert or update or delete on public.cobrancas
  for each row execute function private.registar_auditoria();
create trigger cobranca_contactos_auditoria after insert or update or delete on public.cobranca_contactos
  for each row execute function private.registar_auditoria();

revoke all on public.situacao_credito, public.cobrancas, public.cobranca_contactos from anon, authenticated;
grant select on public.situacao_credito, public.cobrancas, public.cobranca_contactos to authenticated;

alter table public.situacao_credito enable row level security;
alter table public.cobrancas enable row level security;
alter table public.cobranca_contactos enable row level security;

create policy "situacao_credito: ler" on public.situacao_credito for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler'))
      or (select private.pode_ler(instituicao_id, 'cobrancas.ler')));
create policy "cobrancas: ler" on public.cobrancas for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'cobrancas.ler')));
create policy "cobranca_contactos: ler" on public.cobranca_contactos for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'cobrancas.ler')));

-- -----------------------------------------------------------------------------
-- Cálculo diário: atrasos, mora, classe de risco e tarefas de cobrança
-- -----------------------------------------------------------------------------
create or replace function private.calcular_situacao_credito(p_instituicao_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emp record;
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
  v_proximo date;
  v_classe public.classe_risco_credito;
  v_total integer := 0;
begin
  -- mora: valor em atraso (capital + juros) × taxa mensal / 30 × dias depois da carência.
  -- Nunca desce: a mora já registada mantém-se mesmo que o cálculo dê menos.
  for v_emp in
    select e.id, e.instituicao_id, i.configuracoes -> 'cobranca' as cfg
    from public.emprestimos e
    join public.instituicoes i on i.id = e.instituicao_id
    where e.estado = 'activo'
      and (p_instituicao_id is null or e.instituicao_id = p_instituicao_id)
  loop
    v_cfg := coalesce(v_emp.cfg, '{}'::jsonb);
    v_taxa := greatest(coalesce(nullif(v_cfg ->> 'taxa_mora_mensal', '')::numeric, 0), 0);
    v_carencia := greatest(coalesce(nullif(v_cfg ->> 'dias_carencia', '')::integer, 0), 0);
    v_l_atencao := coalesce(nullif(v_cfg ->> 'limiar_atencao', '')::integer, 1);
    v_l_risco := coalesce(nullif(v_cfg ->> 'limiar_risco', '')::integer, 31);
    v_l_perda := coalesce(nullif(v_cfg ->> 'limiar_perda', '')::integer, 91);

    if v_taxa > 0 then
      update public.prestacoes s
        set mora_devida = round(
          (o.capital + o.juros) * v_taxa / 30 * (current_date - s.data_vencimento - v_carencia), 2)
      from private.prestacoes_em_aberto(v_emp.id) o
      where s.id = o.prestacao_id
        and o.capital + o.juros > 0
        and current_date - s.data_vencimento > v_carencia
        and round((o.capital + o.juros) * v_taxa / 30
                  * (current_date - s.data_vencimento - v_carencia), 2) > s.mora_devida;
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

    if v_dias > 0 then
      insert into public.cobrancas (instituicao_id, emprestimo_id, dias_atraso_inicial, valor_em_atraso_inicial, proxima_accao)
      values (v_emp.instituicao_id, v_emp.id, v_dias, v_atraso, current_date)
      on conflict (emprestimo_id) where estado in ('aberta', 'em_curso') do nothing;
    else
      update public.cobrancas
        set estado = 'resolvida', fechada_em = now(), motivo_fecho = 'Atraso regularizado'
        where emprestimo_id = v_emp.id and estado in ('aberta', 'em_curso');
    end if;
    v_total := v_total + 1;
  end loop;

  -- empréstimos que deixaram de estar activos (liquidados, abatidos): sem atraso e cobrança fechada
  update public.situacao_credito sc
    set dias_atraso = 0, prestacoes_em_atraso = 0, valor_em_atraso = 0,
        capital_em_divida = 0, mora_em_divida = 0, proximo_vencimento = null,
        classe_risco = 'normal', actualizado_em = now()
    from public.emprestimos e
    where e.id = sc.emprestimo_id and e.estado <> 'activo'
      and (p_instituicao_id is null or sc.instituicao_id = p_instituicao_id)
      and (sc.dias_atraso > 0 or sc.capital_em_divida > 0);
  update public.cobrancas c
    set estado = case when e.estado = 'liquidado' then 'resolvida'::public.estado_cobranca
                      else 'cancelada'::public.estado_cobranca end,
        fechada_em = now(),
        motivo_fecho = case when e.estado = 'liquidado' then 'Empréstimo liquidado'
                            else 'Empréstimo ' || e.estado::text end
    from public.emprestimos e
    where e.id = c.emprestimo_id and e.estado <> 'activo'
      and c.estado in ('aberta', 'em_curso')
      and (p_instituicao_id is null or c.instituicao_id = p_instituicao_id);

  return v_total;
end;
$$;
revoke all on function private.calcular_situacao_credito(uuid) from public, anon, authenticated;

-- Recalcular a pedido (botão "Actualizar agora"), só a própria instituição
create or replace function public.actualizar_situacao_credito()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'cobrancas.editar') then
    raise exception 'Sem permissão para actualizar a cobrança.';
  end if;
  return private.calcular_situacao_credito(v_inst);
end;
$$;
revoke all on function public.actualizar_situacao_credito() from public, anon;
grant execute on function public.actualizar_situacao_credito() to authenticated;

-- -----------------------------------------------------------------------------
-- Contactos e gestão das tarefas
-- -----------------------------------------------------------------------------
create or replace function public.registar_contacto_cobranca(
  p_id uuid,
  p_cobranca_id uuid,
  p_tipo public.tipo_contacto_cobranca,
  p_resultado public.resultado_contacto_cobranca,
  p_nota text default null,
  p_promessa_data date default null,
  p_promessa_valor numeric default null,
  p_proxima_accao date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_cob public.cobrancas%rowtype;
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'cobrancas.criar') then
    raise exception 'Sem permissão para registar contactos de cobrança.';
  end if;
  if exists (select 1 from public.cobranca_contactos where id = p_id) then
    return p_id;
  end if;
  select * into v_cob from public.cobrancas
    where id = p_cobranca_id and instituicao_id = v_inst
    for update;
  if v_cob.id is null then raise exception 'Cobrança não encontrada.'; end if;
  if v_cob.estado not in ('aberta', 'em_curso') then
    raise exception 'Esta cobrança já está fechada.';
  end if;
  if p_resultado = 'promessa_pagamento' then
    if p_promessa_data is null or p_promessa_data < current_date then
      raise exception 'Indique a data prometida para o pagamento (hoje ou depois).';
    end if;
    if p_promessa_valor is null or p_promessa_valor <= 0 or p_promessa_valor <> round(p_promessa_valor, 2) then
      raise exception 'Indique o valor prometido.';
    end if;
  end if;
  if p_proxima_accao is not null and p_proxima_accao < current_date then
    raise exception 'A próxima acção não pode ficar no passado.';
  end if;

  insert into public.cobranca_contactos (
    id, instituicao_id, cobranca_id, tipo, resultado, nota, promessa_data, promessa_valor
  ) values (
    p_id, v_inst, v_cob.id, p_tipo, p_resultado, nullif(btrim(p_nota), ''),
    case when p_resultado = 'promessa_pagamento' then p_promessa_data end,
    case when p_resultado = 'promessa_pagamento' then p_promessa_valor end
  );

  update public.cobrancas
    set estado = 'em_curso',
        atribuida_a = coalesce(atribuida_a, auth.uid()),
        proxima_accao = coalesce(
          p_proxima_accao,
          case when p_resultado = 'promessa_pagamento' then p_promessa_data end,
          proxima_accao
        )
    where id = v_cob.id;
  return p_id;
end;
$$;
revoke all on function public.registar_contacto_cobranca(uuid, uuid, public.tipo_contacto_cobranca, public.resultado_contacto_cobranca, text, date, numeric, date) from public, anon;
grant execute on function public.registar_contacto_cobranca(uuid, uuid, public.tipo_contacto_cobranca, public.resultado_contacto_cobranca, text, date, numeric, date) to authenticated;

-- Atribuir a um utilizador da instituição (null = sem responsável)
create or replace function public.atribuir_cobranca(p_cobranca_id uuid, p_utilizador uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'cobrancas.editar') then
    raise exception 'Sem permissão para atribuir cobranças.';
  end if;
  if p_utilizador is not null and not exists (
    select 1 from public.perfis where user_id = p_utilizador and instituicao_id = v_inst and activo
  ) then
    raise exception 'Utilizador não encontrado nesta instituição.';
  end if;
  update public.cobrancas set atribuida_a = p_utilizador
    where id = p_cobranca_id and instituicao_id = v_inst and estado in ('aberta', 'em_curso');
  if not found then raise exception 'Cobrança não encontrada ou já fechada.'; end if;
end;
$$;
revoke all on function public.atribuir_cobranca(uuid, uuid) from public, anon;
grant execute on function public.atribuir_cobranca(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Painel: carteira com a distribuição por classe de risco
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
  ),
  classes as (
    select coalesce(sc.classe_risco::text, 'normal') as classe,
           count(*) as quantidade,
           sum(pe.capital_aberto) as capital
    from por_emprestimo pe
    left join public.situacao_credito sc on sc.emprestimo_id = pe.emprestimo_id
    group by 1
  )
  select jsonb_build_object(
    'emprestimos_activos', (select count(*) from public.emprestimos where estado = 'activo'),
    'carteira_activa', coalesce((select sum(capital_aberto) from por_emprestimo), 0),
    'par30', coalesce((select sum(capital_aberto) from por_emprestimo
                       where mais_antiga_em_aberto < current_date - 30), 0),
    'por_classe', coalesce((select jsonb_agg(jsonb_build_object(
                     'classe', classe, 'quantidade', quantidade, 'capital', capital))
                   from classes), '[]'::jsonb),
    'desembolsos', coalesce((select jsonb_agg(jsonb_build_object(
                     'mes', mes, 'valor', valor, 'quantidade', quantidade) order by mes)
                   from desembolsos), '[]'::jsonb)
  );
$$;
revoke all on function public.resumo_carteira() from public, anon;
grant execute on function public.resumo_carteira() to authenticated;

-- -----------------------------------------------------------------------------
-- Agendamento diário às 03:30 UTC (05:30 em Maputo) e primeiro cálculo
-- -----------------------------------------------------------------------------
select cron.unschedule(jobid) from cron.job where jobname = 'phakiti_situacao_credito';
select cron.schedule(
  'phakiti_situacao_credito',
  '30 3 * * *',
  $$ select private.calcular_situacao_credito(); $$
);

select private.calcular_situacao_credito();
