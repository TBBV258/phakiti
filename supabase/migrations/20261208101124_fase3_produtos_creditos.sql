-- =============================================================================
-- Phakiti - Fase 3: produtos, empréstimos, aprovações, garantias e prestações
-- Todos os valores monetários ficam em numeric(18,2).
-- TODO(confirmar): alçadas por papel, exigência legal de garantias e TAEG oficial.
-- =============================================================================

create type public.metodo_amortizacao as enum ('flat', 'saldo_devedor', 'price');
create type public.periodicidade_prestacao as enum ('semanal', 'quinzenal', 'mensal', 'unico');
create type public.estado_produto as enum ('activo', 'inactivo');
create type public.estado_emprestimo as enum (
  'pedido', 'em_analise', 'aprovado', 'rejeitado', 'desembolsado', 'activo', 'liquidado', 'cancelado'
);
create type public.tipo_encargo as enum ('comissao_abertura', 'seguro', 'taxa_servico', 'outro');
create type public.estado_aprovacao as enum ('pendente', 'aprovado', 'rejeitado');
create type public.tipo_garantia as enum (
  'pessoal', 'solidaria', 'fiador', 'veiculo', 'equipamento', 'imovel', 'processo_notarial', 'outro'
);
create type public.estado_garantia as enum ('registada', 'pendente', 'libertada', 'executada');

create table public.produtos_credito (
  id                    uuid primary key default gen_random_uuid(),
  instituicao_id        uuid not null default private.auth_instituicao_id()
                          references public.instituicoes (id) on delete restrict,
  codigo                text not null,
  nome                  text not null check (length(btrim(nome)) between 2 and 120),
  descricao             text,
  activo                public.estado_produto not null default 'activo',
  metodo_amortizacao    public.metodo_amortizacao not null default 'flat',
  periodicidade         public.periodicidade_prestacao not null default 'mensal',
  taxa_mensal           numeric(9,6) not null check (taxa_mensal >= 0),
  prazo_min             integer not null check (prazo_min > 0),
  prazo_max             integer not null check (prazo_max >= prazo_min),
  montante_min          numeric(18,2) not null check (montante_min >= 0),
  montante_max          numeric(18,2) not null check (montante_max >= montante_min),
  exige_garantia        boolean not null default false,
  criado_por            uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em             timestamptz not null default now(),
  actualizado_em        timestamptz not null default now(),
  constraint produtos_credito_id_instituicao_uk unique (id, instituicao_id),
  constraint produtos_credito_codigo_uk unique (instituicao_id, codigo)
);

create index produtos_credito_instituicao_activo_idx
  on public.produtos_credito (instituicao_id, activo);

create table public.emprestimos (
  id                    uuid primary key default gen_random_uuid(),
  instituicao_id        uuid not null default private.auth_instituicao_id()
                          references public.instituicoes (id) on delete restrict,
  numero                text,
  cliente_id            uuid,
  grupo_id              uuid,
  produto_id            uuid not null,
  valor_principal       numeric(18,2) not null check (valor_principal > 0),
  taxa_mensal           numeric(9,6) not null check (taxa_mensal >= 0),
  metodo_amortizacao    public.metodo_amortizacao not null,
  periodicidade         public.periodicidade_prestacao not null,
  prazo_prestacoes      integer not null check (prazo_prestacoes > 0),
  data_pedido           timestamptz not null default now(),
  data_primeiro_vencimento date,
  estado                public.estado_emprestimo not null default 'pedido',
  finalidade            text,
  observacoes           text,
  analisado_por         uuid references auth.users (id) on delete set null,
  aprovado_por          uuid references auth.users (id) on delete set null,
  aprovado_em           timestamptz,
  aprovado_valor        numeric(18,2) check (aprovado_valor > 0),
  desembolsado_por      uuid references auth.users (id) on delete set null,
  desembolsado_em       timestamptz,
  criado_por            uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em             timestamptz not null default now(),
  actualizado_em        timestamptz not null default now(),
  constraint emprestimos_id_instituicao_uk unique (id, instituicao_id),
  constraint emprestimos_destinatario_ck
    check ((cliente_id is not null) <> (grupo_id is not null)),
  constraint emprestimos_numero_uk unique (instituicao_id, numero),
  foreign key (produto_id, instituicao_id)
    references public.produtos_credito (id, instituicao_id) on delete restrict,
  foreign key (cliente_id, instituicao_id)
    references public.clientes (id, instituicao_id) on delete restrict,
  foreign key (grupo_id, instituicao_id)
    references public.grupos (id, instituicao_id) on delete restrict
);

create index emprestimos_instituicao_estado_idx
  on public.emprestimos (instituicao_id, estado);
create index emprestimos_cliente_idx on public.emprestimos (cliente_id);
create index emprestimos_grupo_idx on public.emprestimos (grupo_id);
create index emprestimos_produto_idx on public.emprestimos (produto_id);

create table public.emprestimo_encargos (
  id              uuid primary key default gen_random_uuid(),
  instituicao_id  uuid not null default private.auth_instituicao_id(),
  emprestimo_id   uuid not null,
  tipo            public.tipo_encargo not null,
  descricao       text,
  valor           numeric(18,2) not null check (valor >= 0),
  criado_por      uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em       timestamptz not null default now(),
  foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict
);

create index emprestimo_encargos_emprestimo_idx
  on public.emprestimo_encargos (emprestimo_id);

create table public.prestacoes (
  id              uuid primary key default gen_random_uuid(),
  instituicao_id  uuid not null default private.auth_instituicao_id(),
  emprestimo_id   uuid not null,
  numero          integer not null check (numero > 0),
  data_vencimento date not null,
  capital         numeric(18,2) not null check (capital >= 0),
  juros           numeric(18,2) not null check (juros >= 0),
  total           numeric(18,2) not null check (total >= 0),
  saldo           numeric(18,2) not null check (saldo >= 0),
  criado_em       timestamptz not null default now(),
  foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict,
  constraint prestacoes_emprestimo_numero_uk unique (emprestimo_id, numero)
);

create index prestacoes_emprestimo_vencimento_idx
  on public.prestacoes (emprestimo_id, data_vencimento);

create table public.aprovacoes (
  id              uuid primary key default gen_random_uuid(),
  instituicao_id  uuid not null default private.auth_instituicao_id(),
  emprestimo_id   uuid not null,
  estado          public.estado_aprovacao not null default 'pendente',
  decisao_por     uuid references auth.users (id) on delete set null,
  decisao_em      timestamptz,
  observacoes     text,
  valor_avaliado  numeric(18,2),
  criado_em       timestamptz not null default now(),
  foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict
);

create index aprovacoes_emprestimo_idx on public.aprovacoes (emprestimo_id);

create table public.garantias (
  id              uuid primary key default gen_random_uuid(),
  instituicao_id  uuid not null default private.auth_instituicao_id(),
  emprestimo_id   uuid not null,
  tipo            public.tipo_garantia not null,
  descricao       text not null,
  valor_estimado  numeric(18,2) check (valor_estimado >= 0),
  estado          public.estado_garantia not null default 'pendente',
  ficheiro_path   text,
  nome_ficheiro   text,
  registo_referencia text,
  registado_por   uuid default auth.uid() references auth.users (id) on delete set null,
  registado_em    timestamptz,
  criado_em       timestamptz not null default now(),
  actualizado_em  timestamptz not null default now(),
  foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict,
  constraint garantias_caminho_ck check (
    ficheiro_path is null
    or ficheiro_path like instituicao_id::text || '/garantias/' || emprestimo_id::text || '/%'
  )
);

create index garantias_emprestimo_idx on public.garantias (emprestimo_id);

create trigger produtos_credito_actualizado_em before update on public.produtos_credito
  for each row execute function private.definir_actualizado_em();
create trigger emprestimos_actualizado_em before update on public.emprestimos
  for each row execute function private.definir_actualizado_em();
create trigger garantias_actualizado_em before update on public.garantias
  for each row execute function private.definir_actualizado_em();

create trigger produtos_credito_auditoria after insert or update or delete on public.produtos_credito
  for each row execute function private.registar_auditoria();
create trigger emprestimos_auditoria after insert or update or delete on public.emprestimos
  for each row execute function private.registar_auditoria();
create trigger emprestimo_encargos_auditoria after insert or update or delete on public.emprestimo_encargos
  for each row execute function private.registar_auditoria();
create trigger prestacoes_auditoria after insert or update or delete on public.prestacoes
  for each row execute function private.registar_auditoria();
create trigger aprovacoes_auditoria after insert or update or delete on public.aprovacoes
  for each row execute function private.registar_auditoria();
create trigger garantias_auditoria after insert or update or delete on public.garantias
  for each row execute function private.registar_auditoria();

-- -----------------------------------------------------------------------------
-- Simulação exacta em SQL, equivalente ao src/lib/amortizacao.ts
-- -----------------------------------------------------------------------------

create or replace function public.simular_emprestimo(
  p_capital numeric,
  p_taxa_mensal numeric,
  p_prazo integer,
  p_metodo text default 'flat',
  p_periodicidade text default 'mensal',
  p_primeiro_vencimento date default null
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_i numeric := p_taxa_mensal;
  v_prestacao numeric;
  v_saldo numeric := p_capital;
  v_capital numeric;
  v_juros numeric;
  v_total numeric;
  v_total_juros numeric := 0;
  v_itens jsonb := '[]'::jsonb;
  v_dias integer;
  v_taxa_anual numeric;
  v_juros_total numeric;
  v_juros_acum numeric := 0;
  v_base date;
begin
  if p_capital <= 0 or p_prazo <= 0 or p_taxa_mensal < 0 then
    raise exception 'Parâmetros inválidos';
  end if;
  v_dias := case p_periodicidade
    when 'semanal' then 7
    when 'quinzenal' then 14
    when 'mensal' then 30
    else 0
  end;
  v_taxa_anual := p_taxa_mensal * 12;
  v_juros_total := round(p_capital * v_i * p_prazo, 2);
  -- 1.º vencimento: data indicada ou um período a contar de hoje
  v_base := coalesce(p_primeiro_vencimento - v_dias, current_date);

  if p_metodo = 'price' and p_taxa_mensal > 0 then
    v_prestacao := round(p_capital * v_i /
      nullif(1 - power(1 + v_i, -p_prazo), 0), 2);
  elsif p_taxa_mensal = 0 then
    v_prestacao := round(p_capital / p_prazo, 2);
  else
    v_prestacao := round(p_capital / p_prazo, 2);
  end if;

  for k in 1..p_prazo loop
    if p_metodo = 'flat' then
      v_capital := case when k = p_prazo
        then v_saldo
        else round(p_capital / p_prazo, 2)
      end;
      -- igual ao calcularFlat: a última prestação absorve o arredondamento
      v_juros := case when k = p_prazo
        then v_juros_total - v_juros_acum
        else round(v_juros_total / p_prazo, 2)
      end;
      v_juros_acum := v_juros_acum + v_juros;
    elsif p_metodo = 'saldo_devedor' then
      v_capital := case when k = p_prazo
        then v_saldo
        else round(p_capital / p_prazo, 2)
      end;
      v_juros := round(v_saldo * v_i, 2);
    else
      v_juros := round(v_saldo * v_i, 2);
      v_capital := case when k = p_prazo
        then v_saldo
        else round(v_prestacao - v_juros, 2)
      end;
    end if;

    v_total := round(v_capital + v_juros, 2);
    v_saldo := round(v_saldo - v_capital, 2);
    if v_saldo < 0 then v_saldo := 0; end if;
    v_total_juros := v_total_juros + v_juros;
    v_itens := v_itens || jsonb_build_object(
      'numero', k,
      'data_vencimento', (v_base + (v_dias * k))::text,
      'capital', v_capital,
      'juros', v_juros,
      'total', v_total,
      'saldo', v_saldo
    );
  end loop;

  return jsonb_build_object(
    'prestacoes', v_itens,
    'total_capital', p_capital,
    'total_juros', round(v_total_juros, 2),
    'total_pagar', round(p_capital + v_total_juros, 2),
    'tan', v_taxa_anual,
    'taeg_aproximada', round(
      (v_total_juros / p_capital / p_prazo * 12 * 100),
      2
    )
  );
end;
$$;

revoke all on function public.simular_emprestimo(numeric, numeric, integer, text, text, date) from public, anon;
grant execute on function public.simular_emprestimo(numeric, numeric, integer, text, text, date) to authenticated;

-- -----------------------------------------------------------------------------
-- Guarda do fluxo: estado, aprovação e desembolso só mudam pelas funções
-- decidir_aprovacao / desembolsar_emprestimo; prestações só nascem no desembolso.
-- -----------------------------------------------------------------------------

create or replace function private.guardar_fluxo_emprestimo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_fluxo boolean := coalesce(current_setting('phakiti.fluxo_credito', true), '') = '1';
begin
  if tg_table_name = 'prestacoes' then
    if not v_fluxo then
      raise exception 'As prestações são geradas apenas no desembolso';
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.estado not in ('pedido', 'em_analise')
       or new.aprovado_por is not null or new.aprovado_em is not null or new.aprovado_valor is not null
       or new.desembolsado_por is not null or new.desembolsado_em is not null then
      raise exception 'Um empréstimo novo começa como pedido';
    end if;
    return new;
  end if;

  if v_fluxo then return new; end if;

  if new.aprovado_por is distinct from old.aprovado_por
     or new.aprovado_em is distinct from old.aprovado_em
     or new.aprovado_valor is distinct from old.aprovado_valor
     or new.desembolsado_por is distinct from old.desembolsado_por
     or new.desembolsado_em is distinct from old.desembolsado_em
     or new.instituicao_id is distinct from old.instituicao_id then
    raise exception 'Campos de aprovação e desembolso não podem ser alterados directamente';
  end if;

  if new.estado is distinct from old.estado and not (
       (old.estado = 'pedido' and new.estado in ('em_analise', 'cancelado'))
    or (old.estado = 'em_analise' and new.estado in ('pedido', 'cancelado'))
    or (old.estado = 'aprovado' and new.estado = 'cancelado')
  ) then
    raise exception 'Transição de estado não permitida: % → %', old.estado, new.estado;
  end if;

  -- condições financeiras congeladas depois da análise
  if old.estado not in ('pedido', 'em_analise') and (
       new.valor_principal is distinct from old.valor_principal
    or new.taxa_mensal is distinct from old.taxa_mensal
    or new.metodo_amortizacao is distinct from old.metodo_amortizacao
    or new.periodicidade is distinct from old.periodicidade
    or new.prazo_prestacoes is distinct from old.prazo_prestacoes
    or new.produto_id is distinct from old.produto_id
    or new.cliente_id is distinct from old.cliente_id
    or new.grupo_id is distinct from old.grupo_id
    or new.data_primeiro_vencimento is distinct from old.data_primeiro_vencimento
  ) then
    raise exception 'As condições do empréstimo já não podem ser alteradas';
  end if;

  return new;
end;
$$;

create trigger emprestimos_guardar_fluxo before insert or update on public.emprestimos
  for each row execute function private.guardar_fluxo_emprestimo();
create trigger prestacoes_guardar_fluxo before insert on public.prestacoes
  for each row execute function private.guardar_fluxo_emprestimo();

-- -----------------------------------------------------------------------------
-- Aprovação por alçada e desembolso com bloqueios
-- -----------------------------------------------------------------------------

create or replace function public.decidir_aprovacao(
  p_emprestimo_id uuid,
  p_decisao public.estado_aprovacao,
  p_observacoes text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_emprestimo public.emprestimos%rowtype;
  v_perfil public.perfis%rowtype;
  v_limite numeric;
begin
  select * into v_emprestimo
  from public.emprestimos
  where id = p_emprestimo_id
  for update;
  if not found then raise exception 'Empréstimo não encontrado'; end if;
  if not private.pode_escrever(v_emprestimo.instituicao_id, 'emprestimos.aprovar') then
    raise exception 'Sem permissão para aprovar empréstimos';
  end if;

  if v_emprestimo.estado not in ('pedido', 'em_analise') then
    raise exception 'Só pedidos pendentes podem ser decididos';
  end if;

  select * into v_perfil from public.perfis
  where user_id = auth.uid() and instituicao_id = v_emprestimo.instituicao_id;
  if not found then raise exception 'Perfil não encontrado'; end if;

  -- TODO(confirmar): alçadas por papel em instituicoes.configuracoes.limites_aprovacao
  if v_perfil.papel is distinct from 'admin' then
    select nullif(i.configuracoes -> 'limites_aprovacao' ->> v_perfil.papel::text, '')::numeric
      into v_limite
    from public.instituicoes i
    where i.id = v_emprestimo.instituicao_id;
    if v_limite is null or v_emprestimo.valor_principal > v_limite then
      raise exception 'Valor acima da alçada configurada para este utilizador';
    end if;
  end if;

  if p_decisao not in ('aprovado', 'rejeitado') then
    raise exception 'Decisão inválida';
  end if;

  insert into public.aprovacoes (
    instituicao_id, emprestimo_id, estado, decisao_por, decisao_em, observacoes, valor_avaliado
  ) values (
    v_emprestimo.instituicao_id, v_emprestimo.id,
    p_decisao, auth.uid(), now(), nullif(btrim(p_observacoes), ''),
    v_emprestimo.valor_principal
  );

  perform set_config('phakiti.fluxo_credito', '1', true);
  update public.emprestimos
  set estado = case
        when p_decisao = 'aprovado' then 'aprovado'::public.estado_emprestimo
        else 'rejeitado'::public.estado_emprestimo
      end,
      aprovado_por = case when p_decisao = 'aprovado' then auth.uid() else null end,
      aprovado_em = case when p_decisao = 'aprovado' then now() else null end,
      aprovado_valor = case when p_decisao = 'aprovado' then v_emprestimo.valor_principal else null end,
      observacoes = coalesce(nullif(btrim(p_observacoes), ''), observacoes)
  where id = v_emprestimo.id;
  perform set_config('phakiti.fluxo_credito', '', true);
end;
$$;

create or replace function public.desembolsar_emprestimo(p_emprestimo_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_emprestimo public.emprestimos%rowtype;
  v_produto public.produtos_credito%rowtype;
  v_falta integer;
  v_garantia integer;
  v_saldo numeric;
  v_plano jsonb;
  v_item jsonb;
begin
  select * into v_emprestimo from public.emprestimos where id = p_emprestimo_id for update;
  if not found then raise exception 'Empréstimo não encontrado'; end if;
  if not private.pode_escrever(v_emprestimo.instituicao_id, 'emprestimos.editar') then
    raise exception 'Sem permissão para desembolsar';
  end if;
  if v_emprestimo.estado <> 'aprovado' then
    raise exception 'Só empréstimos aprovados podem ser desembolsados';
  end if;

  select * into v_produto from public.produtos_credito
  where id = v_emprestimo.produto_id;

  if v_emprestimo.cliente_id is not null then
    select count(*) into v_falta
    from public.documentos_cliente_em_falta(v_emprestimo.cliente_id, v_emprestimo.valor_principal);
    if v_falta > 0 then
      raise exception 'Desembolso bloqueado: existem documentos obrigatórios em falta';
    end if;
  end if;

  if v_produto.exige_garantia then
    select count(*) into v_garantia
    from public.garantias g
    where g.emprestimo_id = v_emprestimo.id
      and g.estado = 'registada';
    if v_garantia = 0 then
      raise exception 'Desembolso bloqueado: a garantia exigida não está registada';
    end if;
  end if;

  v_plano := public.simular_emprestimo(
    v_emprestimo.valor_principal,
    v_emprestimo.taxa_mensal,
    v_emprestimo.prazo_prestacoes,
    v_emprestimo.metodo_amortizacao::text,
    v_emprestimo.periodicidade::text,
    v_emprestimo.data_primeiro_vencimento
  );

  perform set_config('phakiti.fluxo_credito', '1', true);
  v_saldo := v_emprestimo.valor_principal;
  for v_item in select * from jsonb_array_elements(v_plano -> 'prestacoes') loop
    v_saldo := v_saldo - (v_item ->> 'capital')::numeric;
    if v_saldo < 0 then v_saldo := 0; end if;
    insert into public.prestacoes (
      instituicao_id, emprestimo_id, numero, data_vencimento,
      capital, juros, total, saldo
    ) values (
      v_emprestimo.instituicao_id,
      v_emprestimo.id,
      (v_item ->> 'numero')::integer,
      (v_item ->> 'data_vencimento')::date,
      (v_item ->> 'capital')::numeric,
      (v_item ->> 'juros')::numeric,
      (v_item ->> 'total')::numeric,
      v_saldo
    );
  end loop;

  update public.emprestimos
  set estado = 'activo',
      desembolsado_por = auth.uid(),
      desembolsado_em = now()
  where id = v_emprestimo.id;
  perform set_config('phakiti.fluxo_credito', '', true);
end;
$$;

revoke all on function public.decidir_aprovacao(uuid, public.estado_aprovacao, text),
                 public.desembolsar_emprestimo(uuid) from public, anon;
grant execute on function public.decidir_aprovacao(uuid, public.estado_aprovacao, text),
                         public.desembolsar_emprestimo(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Permissões por coluna e RLS
-- -----------------------------------------------------------------------------

grant select, insert, update on public.produtos_credito to authenticated;
grant select, insert, update on public.emprestimos to authenticated;
grant select, insert on public.emprestimo_encargos to authenticated;
grant select, insert on public.prestacoes to authenticated;
grant select, insert on public.aprovacoes to authenticated;
grant select, insert, update on public.garantias to authenticated;

alter table public.produtos_credito enable row level security;
alter table public.emprestimos enable row level security;
alter table public.emprestimo_encargos enable row level security;
alter table public.prestacoes enable row level security;
alter table public.aprovacoes enable row level security;
alter table public.garantias enable row level security;

create policy "produtos_credito: ler" on public.produtos_credito for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler')));
create policy "produtos_credito: criar" on public.produtos_credito for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));
create policy "produtos_credito: editar" on public.produtos_credito for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));

create policy "emprestimos: ler" on public.emprestimos for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler')));
create policy "emprestimos: criar" on public.emprestimos for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.criar')));
create policy "emprestimos: editar" on public.emprestimos for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));

create policy "emprestimo_encargos: ler" on public.emprestimo_encargos for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler')));
create policy "emprestimo_encargos: criar" on public.emprestimo_encargos for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));

create policy "prestacoes: ler" on public.prestacoes for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler')));
create policy "prestacoes: criar" on public.prestacoes for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));

create policy "aprovacoes: ler" on public.aprovacoes for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler')));
create policy "aprovacoes: criar" on public.aprovacoes for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.aprovar')));

create policy "garantias: ler" on public.garantias for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'emprestimos.ler')));
create policy "garantias: criar" on public.garantias for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));
create policy "garantias: editar" on public.garantias for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'emprestimos.editar')));

-- Storage já existente: permite anexos de garantias no mesmo bucket privado
drop policy if exists "documentos: carregar na instituição" on storage.objects;
create policy "documentos: carregar na instituição" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (storage.foldername(name))[2] in ('clientes', 'grupos', 'garantias')
    and (select private.pode_escrever(private.auth_instituicao_id(), 'documentos.criar')
         or (storage.foldername(name))[2] = 'garantias'
            and private.pode_escrever(private.auth_instituicao_id(), 'emprestimos.editar'))
  );
