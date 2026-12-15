-- =============================================================================
-- Phakiti - melhorias das Fases 2/3 e início da Fase 4
-- =============================================================================

-- Fase 2: integridade dos grupos
create unique index if not exists grupo_membros_grupo_cliente_uidx
  on public.grupo_membros (grupo_id, cliente_id);

-- Fase 3: destinatário único e plano de prestações íntegro
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'emprestimos_destinatario_unico_chk'
      and conrelid = 'public.emprestimos'::regclass
  ) then
    alter table public.emprestimos
      add constraint emprestimos_destinatario_unico_chk
      check ((cliente_id is null) <> (grupo_id is null));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'emprestimos_valor_prazo_validos_chk'
      and conrelid = 'public.emprestimos'::regclass
  ) then
    alter table public.emprestimos
      add constraint emprestimos_valor_prazo_validos_chk
      check (valor_principal > 0 and prazo_prestacoes > 0);
  end if;
end $$;

create unique index if not exists prestacoes_emprestimo_numero_uidx
  on public.prestacoes (emprestimo_id, numero);

alter table public.produtos_credito
  add column if not exists predefinido boolean not null default true;

create or replace function private.criar_produtos_predefinidos(p_instituicao_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.produtos_credito (
    instituicao_id, codigo, nome, descricao, activo, metodo_amortizacao,
    periodicidade, taxa_mensal, prazo_min, prazo_max,
    montante_min, montante_max, exige_garantia, predefinido
  )
  values
    (p_instituicao_id, 'MICRO', 'Microcrédito', 'Produto de microcrédito para actividades económicas.',
     'activo', 'flat', 'mensal', 0.05, 1, 12, 1000, 50000, false, true),
    (p_instituicao_id, 'SOLIDARIO', 'Crédito solidário', 'Crédito concedido a membros de um grupo solidário.',
     'activo', 'price', 'mensal', 0.04, 1, 12, 1000, 100000, true, true),
    (p_instituicao_id, 'CONSUMO', 'Crédito de consumo', 'Crédito para despesas pessoais ou familiares.',
     'activo', 'saldo_devedor', 'mensal', 0.04, 1, 24, 500, 30000, false, true),
    (p_instituicao_id, 'EMPRESARIAL', 'Microcrédito empresarial', 'Capital de giro e investimento de pequeno porte.',
     'activo', 'price', 'mensal', 0.045, 1, 36, 5000, 250000, true, true)
  on conflict (instituicao_id, codigo) do nothing;
end;
$$;
revoke all on function private.criar_produtos_predefinidos(uuid) from public;

create unique index if not exists produtos_credito_instituicao_codigo_uidx
  on public.produtos_credito (instituicao_id, codigo);

create or replace function private.instituicao_inicializar_produtos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.criar_produtos_predefinidos(new.id);
  return new;
end;
$$;

drop trigger if exists instituicoes_criar_produtos_predefinidos on public.instituicoes;
create trigger instituicoes_criar_produtos_predefinidos
  after insert on public.instituicoes
  for each row execute function private.instituicao_inicializar_produtos();

do $$
declare
  v_inst uuid;
begin
  for v_inst in select id from public.instituicoes loop
    perform private.criar_produtos_predefinidos(v_inst);
  end loop;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'prestacoes_valores_validos_chk'
      and conrelid = 'public.prestacoes'::regclass
  ) then
    alter table public.prestacoes
      add constraint prestacoes_valores_validos_chk
      check (capital >= 0 and juros >= 0 and total >= 0 and saldo >= 0);
  end if;
end $$;

create type public.estado_pagamento as enum ('pendente', 'confirmado', 'estornado');
create type public.tipo_pagamento as enum ('normal', 'estorno');
create type public.tipo_renegociacao as enum ('prorrogacao', 'reescalonamento', 'reestruturacao', 'perdao_parcial', 'abate');
create type public.estado_renegociacao as enum ('proposta', 'aprovada', 'rejeitada');

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id()
    references public.instituicoes(id),
  emprestimo_id uuid not null references public.emprestimos(id),
  prestacao_id uuid references public.prestacoes(id),
  tipo tipo_pagamento not null default 'normal',
  estado estado_pagamento not null default 'pendente',
  valor numeric(18,2) not null check (valor > 0),
  data_pagamento date not null default current_date,
  referencia_externa text,
  comprovativo_path text,
  nome_ficheiro text,
  chave_idempotencia text,
  pagamento_original_id uuid references public.pagamentos(id),
  motivo_estorno text,
  criado_por uuid references auth.users(id) default auth.uid(),
  confirmado_por uuid references auth.users(id),
  confirmado_em timestamptz,
  criado_em timestamptz not null default now()
);

create unique index pagamentos_idempotencia_uidx
  on public.pagamentos (instituicao_id, chave_idempotencia)
  where chave_idempotencia is not null;
create index pagamentos_emprestimo_idx on public.pagamentos (instituicao_id, emprestimo_id, criado_em desc);

create table public.pagamento_alocacoes (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id()
    references public.instituicoes(id),
  pagamento_id uuid not null references public.pagamentos(id),
  prestacao_id uuid not null references public.prestacoes(id),
  mora numeric(18,2) not null default 0 check (mora >= 0),
  juros numeric(18,2) not null default 0 check (juros >= 0),
  capital numeric(18,2) not null default 0 check (capital >= 0),
  criado_em timestamptz not null default now()
);

create index pagamento_alocacoes_pagamento_idx
  on public.pagamento_alocacoes (instituicao_id, pagamento_id);

create table public.recibos (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id()
    references public.instituicoes(id),
  pagamento_id uuid not null unique references public.pagamentos(id),
  numero text not null,
  emitido_em timestamptz not null default now()
);

create unique index recibos_instituicao_numero_uidx
  on public.recibos (instituicao_id, numero);

create table public.renegociacoes (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id()
    references public.instituicoes(id),
  emprestimo_id uuid not null references public.emprestimos(id),
  tipo tipo_renegociacao not null,
  estado estado_renegociacao not null default 'proposta',
  observacoes text,
  nova_data_primeiro_vencimento date,
  novo_prazo_prestacoes integer check (novo_prazo_prestacoes is null or novo_prazo_prestacoes > 0),
  novo_valor_total numeric(18,2) check (novo_valor_total is null or novo_valor_total >= 0),
  criado_por uuid references auth.users(id) default auth.uid(),
  decidido_por uuid references auth.users(id),
  decidido_em timestamptz,
  criado_em timestamptz not null default now()
);

create or replace function public.registar_pagamento(
  p_emprestimo_id uuid,
  p_valor numeric,
  p_data_pagamento date,
  p_comprovativo_path text,
  p_nome_ficheiro text default null,
  p_referencia_externa text default null,
  p_chave_idempotencia text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_inst uuid;
begin
  if not private.tem_permissao('pagamentos.criar') then
    raise exception 'Sem permissão para registar pagamentos.';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'O valor do pagamento deve ser positivo.';
  end if;
  if coalesce(btrim(p_comprovativo_path), '') = '' then
    raise exception 'O comprovativo é obrigatório.';
  end if;
  v_inst := private.auth_instituicao_id();
  if not exists (
    select 1 from public.emprestimos e
    where e.id = p_emprestimo_id
      and e.instituicao_id = v_inst
      and e.estado in ('desembolsado', 'activo')
  ) then
    raise exception 'Empréstimo não elegível para pagamento.';
  end if;
  if p_chave_idempotencia is not null then
    select id into v_id from public.pagamentos
      where instituicao_id = v_inst
        and chave_idempotencia = p_chave_idempotencia;
    if v_id is not null then return v_id; end if;
  end if;
  insert into public.pagamentos (
    instituicao_id, emprestimo_id, tipo, estado, valor, data_pagamento,
    referencia_externa, comprovativo_path, nome_ficheiro, chave_idempotencia
  ) values (
    v_inst, p_emprestimo_id, 'normal', 'pendente', p_valor, p_data_pagamento,
    p_referencia_externa, p_comprovativo_path, p_nome_ficheiro, p_chave_idempotencia
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.registar_pagamento(uuid,numeric,date,text,text,text,text) from public;

create or replace function public.confirmar_pagamento(p_pagamento_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pag public.pagamentos%rowtype;
  v_restante numeric(18,2);
  v_prestacao public.prestacoes%rowtype;
  v_abater numeric(18,2);
  v_juros numeric(18,2);
  v_capital numeric(18,2);
  v_numero text;
begin
  if not private.tem_permissao('pagamentos.confirmar') then
    raise exception 'Sem permissão para confirmar pagamentos.';
  end if;
  select * into v_pag from public.pagamentos
    where id = p_pagamento_id and instituicao_id = private.auth_instituicao_id();
  if v_pag.id is null then raise exception 'Pagamento não encontrado.'; end if;
  if v_pag.estado <> 'pendente' then raise exception 'O pagamento já foi processado.'; end if;

  v_restante := v_pag.valor;
  for v_prestacao in
    select * from public.prestacoes
      where emprestimo_id = v_pag.emprestimo_id
      and instituicao_id = v_pag.instituicao_id
      and saldo > 0
      order by numero
  loop
    exit when v_restante <= 0;
    v_abater := least(v_restante, v_prestacao.saldo);
    v_juros := least(v_abater, v_prestacao.juros);
    v_capital := v_abater - v_juros;
    insert into public.pagamento_alocacoes (
      instituicao_id, pagamento_id, prestacao_id, mora, juros, capital
    ) values (
      v_pag.instituicao_id, v_pag.id, v_prestacao.id, 0, v_juros, v_capital
    );
    update public.prestacoes set saldo = round(saldo - v_abater, 2)
      where id = v_prestacao.id;
    v_restante := v_restante - v_abater;
  end loop;

  update public.pagamentos set
    estado = 'confirmado',
    confirmado_por = auth.uid(),
    confirmado_em = now()
    where id = v_pag.id;

  if not exists (
    select 1 from public.prestacoes
      where emprestimo_id = v_pag.emprestimo_id and saldo > 0
  ) then
    update public.emprestimos set estado = 'liquidado'
      where id = v_pag.emprestimo_id;
  end if;

  select coalesce(max(numero), '0001') into v_numero
    from public.recibos where instituicao_id = v_pag.instituicao_id;
  v_numero := lpad((coalesce(v_numero, '0000')::bigint + 1)::text, 4, '0');
  insert into public.recibos (instituicao_id, pagamento_id, numero)
    values (v_pag.instituicao_id, v_pag.id, v_numero);
  return v_pag.id;
end;
$$;
revoke all on function public.confirmar_pagamento(uuid) from public;

create or replace function public.estornar_pagamento(p_pagamento_id uuid, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pag public.pagamentos%rowtype;
  v_estorno uuid;
  v_alloc public.pagamento_alocacoes%rowtype;
begin
  if not private.tem_permissao('pagamentos.confirmar') then
    raise exception 'Sem permissão para estornar pagamentos.';
  end if;
  select * into v_pag from public.pagamentos
    where id = p_pagamento_id and instituicao_id = private.auth_instituicao_id();
  if v_pag.id is null or v_pag.estado <> 'confirmado' then
    raise exception 'Só pagamentos confirmados podem ser estornados.';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Indique o motivo do estorno.'; end if;

  insert into public.pagamentos (
    instituicao_id, emprestimo_id, tipo, estado, valor, data_pagamento,
    pagamento_original_id, motivo_estorno, chave_idempotencia
  ) values (
    v_pag.instituicao_id, v_pag.emprestimo_id, 'estorno', 'confirmado',
    v_pag.valor, current_date, v_pag.id, p_motivo,
    'estorno:' || v_pag.id::text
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
    update public.prestacoes set saldo = round(saldo + v_alloc.mora + v_alloc.juros + v_alloc.capital, 2)
      where id = v_alloc.prestacao_id;
  end loop;
  update public.pagamentos set estado = 'estornado' where id = v_pag.id;
  update public.emprestimos set estado = 'activo'
    where id = v_pag.emprestimo_id and estado = 'liquidado';
  return v_estorno;
end;
$$;
revoke all on function public.estornar_pagamento(uuid,text) from public;

alter table public.pagamentos enable row level security;
alter table public.pagamento_alocacoes enable row level security;
alter table public.recibos enable row level security;
alter table public.renegociacoes enable row level security;

create policy "pagamentos: ler" on public.pagamentos for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.dispositivo_valido()
    and private.tem_permissao('pagamentos.ler'));
create policy "pagamentos: criar" on public.pagamentos for insert to authenticated
  with check (instituicao_id = private.auth_instituicao_id()
    and private.tem_permissao('pagamentos.criar')
    and tipo = 'normal' and estado = 'pendente');

create policy "pagamento_alocacoes: ler" on public.pagamento_alocacoes for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.dispositivo_valido()
    and private.tem_permissao('pagamentos.ler'));

create policy "recibos: ler" on public.recibos for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.dispositivo_valido()
    and private.tem_permissao('pagamentos.ler'));

create policy "renegociacoes: ler" on public.renegociacoes for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.dispositivo_valido()
    and private.tem_permissao('renegociacoes.ler'));
create policy "renegociacoes: criar" on public.renegociacoes for insert to authenticated
  with check (instituicao_id = private.auth_instituicao_id()
    and private.tem_permissao('renegociacoes.propor'));
create policy "renegociacoes: editar" on public.renegociacoes for update to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.tem_permissao('renegociacoes.aprovar'))
  with check (instituicao_id = private.auth_instituicao_id());
