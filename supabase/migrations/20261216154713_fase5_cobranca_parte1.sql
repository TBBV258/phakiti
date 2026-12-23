-- =============================================================================
-- Phakiti - Fase 5: situação de crédito, mora, risco, cobrança e acordos
--
-- 1. situacao_credito: dias de atraso, valor em atraso e classe de risco de
--    cada empréstimo activo, recalculados todos os dias (pg_cron) ou a pedido.
-- 2. Mora segundo o Código de Conduta (Aviso n.º 8/GBM/2021):
--      K = PV × TJM × d / 365
--    PV = prestação vencida e não paga, TJM = taxa anual de juros de mora,
--    d = dias desde o dia seguinte ao vencimento. A taxa não pode passar de 2%
--    e a mora total de um crédito não passa do capital concedido.
--    Por omissão a taxa é 0 (sem mora) até a instituição a definir.
-- 3. cobrancas: uma tarefa aberta por empréstimo em atraso; fecha sozinha
--    quando o atraso é regularizado.
-- 4. cobranca_contactos: histórico (só acrescenta) de chamadas, SMS,
--    WhatsApp e visitas, com promessas de pagamento.
-- 5. acordos_pagamento: o cliente reconhece o valor em atraso e paga-o numa
--    entrada mais algumas prestações, sem alterar o contrato. As prestações
--    normais que vencem durante o acordo continuam devidas. Falhar um
--    pagamento além da tolerância torna o acordo incumprido.
--
-- Configuração (instituicoes.configuracoes -> 'cobranca'), gravada por
-- public.guardar_configuracao_cobranca():
--   taxa_mora_anual         fracção, de 0 a 0.02 (2%)
--   dias_carencia           dias sem mora depois do vencimento (0 a 30)
--   limiar_atencao          dias de atraso para a classe "atenção" (1)
--   limiar_risco            ... "risco" (31)
--   limiar_perda            ... "perda provável" (91)
--   acordo_max_prestacoes   prestações máximas de um acordo (12)
--   acordo_dias_tolerancia  dias de tolerância antes de quebrar o acordo (3)
--   acordo_entrada_minima   fracção mínima de entrada (0)
-- TODO(confirmar): Aviso n.º 8/GBM/2021 em vigor e aplicável à instituição;
-- classes de risco e limiares (crédito vencido a partir de 1 dia e crédito
-- em incumprimento acima de 90 dias, segundo o Aviso n.º 16/GBM/2013).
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
-- Acordos de pagamento
-- -----------------------------------------------------------------------------
create type public.estado_acordo as enum ('activo', 'cumprido', 'incumprido', 'cancelado');

create table public.acordos_pagamento (
  id                  uuid primary key,
  instituicao_id      uuid not null default private.auth_instituicao_id()
                        references public.instituicoes (id),
  emprestimo_id       uuid not null,
  cobranca_id         uuid,
  estado              public.estado_acordo not null default 'activo',
  valor_acordado      numeric(18,2) not null check (valor_acordado > 0),
  entrada             numeric(18,2) not null default 0 check (entrada >= 0),
  numero_prestacoes   integer not null check (numero_prestacoes between 1 and 60),
  periodicidade       public.periodicidade_prestacao not null check (periodicidade <> 'unico'),
  suspender_mora      boolean not null default false,
  dias_tolerancia     integer not null default 3 check (dias_tolerancia between 0 and 30),
  observacoes         text,
  -- pagamentos confirmados (líquidos de estornos) do empréstimo quando o acordo nasceu
  pago_antes          numeric(18,2) not null default 0,
  -- pago desde o início do acordo e o que era exigido até hoje (actualizados pelo cálculo diário)
  valor_pago          numeric(18,2) not null default 0,
  exigido_ate_hoje    numeric(18,2) not null default 0,
  proxima_data        date,
  actualizado_em      timestamptz not null default now(),
  criado_por          uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em           timestamptz not null default now(),
  fechado_em          timestamptz,
  motivo_fecho        text,
  constraint acordos_id_instituicao_uk unique (id, instituicao_id),
  constraint acordos_emprestimo_fk foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict,
  constraint acordos_cobranca_fk foreign key (cobranca_id, instituicao_id)
    references public.cobrancas (id, instituicao_id) on delete restrict,
  constraint acordos_entrada_ck check (entrada < valor_acordado)
);
create unique index acordos_um_activo_uidx on public.acordos_pagamento (emprestimo_id) where estado = 'activo';
create index acordos_instituicao_estado_idx on public.acordos_pagamento (instituicao_id, estado);

create table public.acordo_prestacoes (
  id               uuid primary key default gen_random_uuid(),
  instituicao_id   uuid not null references public.instituicoes (id),
  acordo_id        uuid not null,
  numero           integer not null check (numero >= 0), -- 0 = entrada
  data_vencimento  date not null,
  valor            numeric(18,2) not null check (valor > 0),
  constraint acordo_prestacoes_acordo_fk foreign key (acordo_id, instituicao_id)
    references public.acordos_pagamento (id, instituicao_id) on delete restrict,
  constraint acordo_prestacoes_numero_uk unique (acordo_id, numero)
);

create trigger acordos_pagamento_auditoria after insert or update or delete on public.acordos_pagamento
  for each row execute function private.registar_auditoria();
create trigger acordo_prestacoes_auditoria after insert or update or delete on public.acordo_prestacoes
  for each row execute function private.registar_auditoria();

revoke all on public.acordos_pagamento, public.acordo_prestacoes from anon, authenticated;
grant select on public.acordos_pagamento, public.acordo_prestacoes to authenticated;
alter table public.acordos_pagamento enable row level security;
alter table public.acordo_prestacoes enable row level security;
create policy "acordos_pagamento: ler" on public.acordos_pagamento for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'cobrancas.ler')));
create policy "acordo_prestacoes: ler" on public.acordo_prestacoes for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'cobrancas.ler')));

-- Pagamentos confirmados de um empréstimo, líquidos de estornos
create or replace function private.pago_liquido(p_emprestimo_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case when p.tipo = 'estorno' then -p.valor else p.valor end), 0)
  from public.pagamentos p
  where p.emprestimo_id = p_emprestimo_id
    and p.estado in ('confirmado', 'estornado');
$$;
revoke all on function private.pago_liquido(uuid) from public, anon, authenticated;

-- Lê um inteiro da configuração dentro de limites (valor por omissão se faltar ou for inválido)
create or replace function private.cfg_inteiro(p_cfg jsonb, p_chave text, p_omissao integer, p_min integer, p_max integer)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v integer;
begin
  v := nullif(p_cfg ->> p_chave, '')::integer;
  if v is null or v < p_min or v > p_max then return p_omissao; end if;
  return v;
exception when others then
  return p_omissao;
end;
$$;
revoke all on function private.cfg_inteiro(jsonb, text, integer, integer, integer) from public, anon, authenticated;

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
      and (sc.dias_atraso > 0 or sc.capital_em_divida > 0);
  update public.acordos_pagamento a
    set estado = case when e.estado = 'liquidado' then 'cumprido'::public.estado_acordo
                      else 'cancelado'::public.estado_acordo end,
        fechado_em = now(), proxima_data = null, actualizado_em = now(),
        motivo_fecho = case when e.estado = 'liquidado' then 'Empréstimo liquidado'
                            else 'Empréstimo ' || e.estado::text end
    from public.emprestimos e
    where e.id = a.emprestimo_id and e.estado <> 'activo' and a.estado = 'activo'
      and (p_instituicao_id is null or a.instituicao_id = p_instituicao_id);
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
-- Acordos de pagamento: criar e cancelar
-- TODO(confirmar): minuta jurídica do acordo (reconhecimento de dívida) e
-- regras internas de entrada mínima, prazo máximo e tolerância.
-- -----------------------------------------------------------------------------
create or replace function public.criar_acordo_pagamento(
  p_id uuid,
  p_emprestimo_id uuid,
  p_entrada numeric,
  p_data_entrada date,
  p_numero_prestacoes integer,
  p_periodicidade public.periodicidade_prestacao,
  p_primeira_data date,
  p_suspender_mora boolean default false,
  p_observacoes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_emp public.emprestimos%rowtype;
  v_existente public.acordos_pagamento%rowtype;
  v_cfg jsonb;
  v_max integer;
  v_tol integer;
  v_entrada_min numeric;
  v_valor numeric(18,2);
  v_resto numeric(18,2);
  v_parcela numeric(18,2);
  v_minima numeric(18,2);
  v_cobranca uuid;
  v_data date;
  v_entrada numeric(18,2) := coalesce(p_entrada, 0);
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'cobrancas.criar') then
    raise exception 'Sem permissão para criar acordos de pagamento.';
  end if;

  select * into v_existente from public.acordos_pagamento where id = p_id;
  if v_existente.id is not null then
    if v_existente.instituicao_id <> v_inst or v_existente.emprestimo_id <> p_emprestimo_id then
      raise exception 'Identificador de acordo já usado.';
    end if;
    return v_existente.id;
  end if;

  select * into v_emp from public.emprestimos
    where id = p_emprestimo_id and instituicao_id = v_inst
    for update;
  if v_emp.id is null then raise exception 'Empréstimo não encontrado.'; end if;
  if v_emp.estado <> 'activo' then raise exception 'Só empréstimos activos podem ter acordos de pagamento.'; end if;
  if exists (select 1 from public.acordos_pagamento where emprestimo_id = v_emp.id and estado = 'activo') then
    raise exception 'Este empréstimo já tem um acordo de pagamento activo.';
  end if;

  select coalesce(configuracoes -> 'cobranca', '{}'::jsonb) into v_cfg
    from public.instituicoes where id = v_inst;
  v_max := private.cfg_inteiro(v_cfg, 'acordo_max_prestacoes', 12, 1, 60);
  v_tol := private.cfg_inteiro(v_cfg, 'acordo_dias_tolerancia', 3, 0, 30);
  begin
    v_entrada_min := least(greatest(coalesce(nullif(v_cfg ->> 'acordo_entrada_minima', '')::numeric, 0), 0), 0.9);
  exception when others then
    v_entrada_min := 0;
  end;

  select coalesce(sum(o.mora + o.juros + o.capital), 0) into v_valor
    from private.prestacoes_em_aberto(v_emp.id) o
    where o.data_vencimento < current_date;
  if v_valor <= 0 then raise exception 'Este empréstimo não tem valores em atraso.'; end if;

  if v_entrada < 0 or v_entrada <> round(v_entrada, 2) then
    raise exception 'Entrada inválida (até duas casas decimais).';
  end if;
  if v_entrada >= v_valor then
    raise exception 'A entrada cobre todo o atraso (% MT): registe um pagamento normal em vez de um acordo.', v_valor;
  end if;
  v_minima := round(v_valor * v_entrada_min, 2);
  if v_entrada < v_minima then
    raise exception 'A entrada mínima definida pela instituição é % MT.', v_minima;
  end if;
  if v_entrada > 0 and (p_data_entrada is null or p_data_entrada < current_date) then
    raise exception 'Indique a data da entrada (hoje ou depois).';
  end if;
  if p_numero_prestacoes is null or p_numero_prestacoes < 1 or p_numero_prestacoes > v_max then
    raise exception 'O acordo pode ter de 1 a % prestações.', v_max;
  end if;
  if p_periodicidade is null or p_periodicidade = 'unico' then
    raise exception 'Escolha a periodicidade das prestações do acordo.';
  end if;
  if p_primeira_data is null or p_primeira_data < current_date then
    raise exception 'A primeira prestação do acordo não pode ficar no passado.';
  end if;
  if v_entrada > 0 and p_primeira_data < p_data_entrada then
    raise exception 'A primeira prestação tem de ser depois da entrada.';
  end if;

  v_resto := v_valor - v_entrada;
  v_parcela := round(v_resto / p_numero_prestacoes, 2);
  if v_parcela <= 0 then raise exception 'O valor é pequeno demais para tantas prestações.'; end if;

  select id into v_cobranca from public.cobrancas
    where emprestimo_id = v_emp.id and estado in ('aberta', 'em_curso');

  insert into public.acordos_pagamento (
    id, instituicao_id, emprestimo_id, cobranca_id, valor_acordado, entrada,
    numero_prestacoes, periodicidade, suspender_mora, dias_tolerancia, observacoes,
    pago_antes, proxima_data
  ) values (
    p_id, v_inst, v_emp.id, v_cobranca, v_valor, v_entrada,
    p_numero_prestacoes, p_periodicidade, coalesce(p_suspender_mora, false), v_tol,
    nullif(btrim(p_observacoes), ''),
    private.pago_liquido(v_emp.id),
    case when v_entrada > 0 then p_data_entrada else p_primeira_data end
  );

  if v_entrada > 0 then
    insert into public.acordo_prestacoes (instituicao_id, acordo_id, numero, data_vencimento, valor)
    values (v_inst, p_id, 0, p_data_entrada, v_entrada);
  end if;
  for k in 1..p_numero_prestacoes loop
    v_data := case p_periodicidade
      when 'semanal' then p_primeira_data + 7 * (k - 1)
      when 'quinzenal' then p_primeira_data + 14 * (k - 1)
      else (p_primeira_data + make_interval(months => k - 1))::date
    end;
    insert into public.acordo_prestacoes (instituicao_id, acordo_id, numero, data_vencimento, valor)
    values (
      v_inst, p_id, k, v_data,
      case when k = p_numero_prestacoes then v_resto - v_parcela * (p_numero_prestacoes - 1) else v_parcela end
    );
  end loop;

  if v_cobranca is not null then
    update public.cobrancas
      set estado = 'em_curso',
          atribuida_a = coalesce(atribuida_a, auth.uid()),
          proxima_accao = case when v_entrada > 0 then p_data_entrada else p_primeira_data end
      where id = v_cobranca;
  end if;
  return p_id;
end;
$$;
revoke all on function public.criar_acordo_pagamento(uuid, uuid, numeric, date, integer, public.periodicidade_prestacao, date, boolean, text) from public, anon;
grant execute on function public.criar_acordo_pagamento(uuid, uuid, numeric, date, integer, public.periodicidade_prestacao, date, boolean, text) to authenticated;

create or replace function public.cancelar_acordo_pagamento(p_acordo_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_ac public.acordos_pagamento%rowtype;
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'cobrancas.editar') then
    raise exception 'Sem permissão para cancelar acordos de pagamento.';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Indique o motivo do cancelamento.'; end if;
  select * into v_ac from public.acordos_pagamento
    where id = p_acordo_id and instituicao_id = v_inst
    for update;
  if v_ac.id is null then raise exception 'Acordo não encontrado.'; end if;
  if v_ac.estado <> 'activo' then raise exception 'Este acordo já está fechado.'; end if;
  update public.acordos_pagamento
    set estado = 'cancelado', fechado_em = now(), proxima_data = null,
        motivo_fecho = btrim(p_motivo), actualizado_em = now()
    where id = v_ac.id;
  update public.cobrancas set proxima_accao = current_date
    where emprestimo_id = v_ac.emprestimo_id and estado in ('aberta', 'em_curso');
end;
$$;
revoke all on function public.cancelar_acordo_pagamento(uuid, text) from public, anon;
grant execute on function public.cancelar_acordo_pagamento(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Configuração da cobrança (ecrã Configurações), com os limites validados aqui
-- -----------------------------------------------------------------------------
create or replace function public.guardar_configuracao_cobranca(
  p_taxa_mora_anual numeric,
  p_dias_carencia integer,
  p_limiar_atencao integer,
  p_limiar_risco integer,
  p_limiar_perda integer,
  p_acordo_max_prestacoes integer,
  p_acordo_dias_tolerancia integer,
  p_acordo_entrada_minima numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'configuracoes.editar') then
    raise exception 'Sem permissão para alterar as configurações.';
  end if;
  if p_taxa_mora_anual is null or p_taxa_mora_anual < 0 or p_taxa_mora_anual > 0.02 then
    raise exception 'A taxa de juros de mora tem de estar entre 0%% e 2%% (Aviso n.º 8/GBM/2021).';
  end if;
  if p_dias_carencia is null or p_dias_carencia < 0 or p_dias_carencia > 30 then
    raise exception 'Os dias de carência têm de estar entre 0 e 30.';
  end if;
  if p_limiar_atencao is null or p_limiar_risco is null or p_limiar_perda is null
     or p_limiar_atencao < 1 or p_limiar_atencao >= p_limiar_risco
     or p_limiar_risco >= p_limiar_perda or p_limiar_perda > 1095 then
    raise exception 'Os limites das classes têm de crescer: atenção < risco < perda (máximo 1095 dias).';
  end if;
  if p_acordo_max_prestacoes is null or p_acordo_max_prestacoes < 1 or p_acordo_max_prestacoes > 60 then
    raise exception 'O máximo de prestações de um acordo tem de estar entre 1 e 60.';
  end if;
  if p_acordo_dias_tolerancia is null or p_acordo_dias_tolerancia < 0 or p_acordo_dias_tolerancia > 30 then
    raise exception 'A tolerância dos acordos tem de estar entre 0 e 30 dias.';
  end if;
  if p_acordo_entrada_minima is null or p_acordo_entrada_minima < 0 or p_acordo_entrada_minima > 0.9 then
    raise exception 'A entrada mínima tem de estar entre 0%% e 90%%.';
  end if;

  update public.instituicoes
    set configuracoes = coalesce(configuracoes, '{}'::jsonb) || jsonb_build_object('cobranca', jsonb_build_object(
      'taxa_mora_anual', round(p_taxa_mora_anual, 6),
      'dias_carencia', p_dias_carencia,
      'limiar_atencao', p_limiar_atencao,
      'limiar_risco', p_limiar_risco,
      'limiar_perda', p_limiar_perda,
      'acordo_max_prestacoes', p_acordo_max_prestacoes,
      'acordo_dias_tolerancia', p_acordo_dias_tolerancia,
      'acordo_entrada_minima', round(p_acordo_entrada_minima, 4)
    ))
    where id = v_inst;
end;
$$;
revoke all on function public.guardar_configuracao_cobranca(numeric, integer, integer, integer, integer, integer, integer, numeric) from public, anon;
grant execute on function public.guardar_configuracao_cobranca(numeric, integer, integer, integer, integer, integer, integer, numeric) to authenticated;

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
