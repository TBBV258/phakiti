-- =============================================================================
-- Phakiti - Fase 4: produtos predefinidos, pagamentos e estornos
-- =============================================================================

alter table public.produtos_credito
  add column if not exists predefinido boolean not null default false;

create or replace function private.criar_produtos_predefinidos(p_instituicao_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- TODO(confirmar): taxas e limites comerciais devem ser validados por cada instituição.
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
revoke all on function private.criar_produtos_predefinidos(uuid) from public, anon, authenticated;
revoke all on function private.instituicao_inicializar_produtos() from public, anon, authenticated;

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

alter table public.prestacoes
  add column if not exists mora_devida numeric(18,2) not null default 0
    check (mora_devida >= 0);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'prestacoes_id_instituicao_uk'
      and conrelid = 'public.prestacoes'::regclass
  ) then
    alter table public.prestacoes
      add constraint prestacoes_id_instituicao_uk unique (id, instituicao_id);
  end if;
end $$;

create type public.estado_pagamento as enum ('pendente', 'confirmado', 'estornado');
create type public.tipo_pagamento as enum ('normal', 'estorno');
-- TODO(confirmar): tipologias, critérios e efeitos legais da renegociação.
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
  criado_em timestamptz not null default now(),
  constraint pagamentos_id_instituicao_uk unique (id, instituicao_id),
  constraint pagamentos_emprestimo_inst_fk
    foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict,
  constraint pagamentos_prestacao_inst_fk
    foreign key (prestacao_id, instituicao_id)
    references public.prestacoes (id, instituicao_id) on delete restrict,
  constraint pagamentos_estorno_inst_fk
    foreign key (pagamento_original_id, instituicao_id)
    references public.pagamentos (id, instituicao_id) on delete restrict,
  constraint pagamentos_tipo_ck check (
    (tipo = 'normal' and pagamento_original_id is null and motivo_estorno is null
      and comprovativo_path is not null)
    or (tipo = 'estorno' and pagamento_original_id is not null
      and length(btrim(motivo_estorno)) > 0)
  ),
  constraint pagamentos_comprovativo_path_ck check (
    comprovativo_path is null
    or comprovativo_path like instituicao_id::text || '/pagamentos/' || emprestimo_id::text || '/%'
  )
);

create unique index pagamentos_idempotencia_uidx
  on public.pagamentos (instituicao_id, chave_idempotencia)
  where chave_idempotencia is not null;
create unique index pagamentos_estorno_unico_uidx
  on public.pagamentos (pagamento_original_id)
  where tipo = 'estorno';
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
  criado_em timestamptz not null default now(),
  foreign key (pagamento_id, instituicao_id)
    references public.pagamentos (id, instituicao_id) on delete restrict,
  foreign key (prestacao_id, instituicao_id)
    references public.prestacoes (id, instituicao_id) on delete restrict
);

create index pagamento_alocacoes_pagamento_idx
  on public.pagamento_alocacoes (instituicao_id, pagamento_id);

create table public.recibos (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id()
    references public.instituicoes(id),
  pagamento_id uuid not null,
  numero text not null,
  emitido_em timestamptz not null default now(),
  foreign key (pagamento_id, instituicao_id)
    references public.pagamentos (id, instituicao_id) on delete restrict,
  constraint recibos_pagamento_unico unique (pagamento_id)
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
  criado_em timestamptz not null default now(),
  foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict
);

create table private.sequencias_recibo (
  instituicao_id uuid primary key references public.instituicoes(id) on delete restrict,
  ultimo_numero bigint not null default 0 check (ultimo_numero >= 0)
);
alter table private.sequencias_recibo enable row level security;
revoke all on table private.sequencias_recibo from public, anon, authenticated;

revoke all on public.pagamentos, public.pagamento_alocacoes, public.recibos, public.renegociacoes
  from anon, authenticated;
grant select on public.pagamentos, public.pagamento_alocacoes, public.recibos, public.renegociacoes
  to authenticated;

revoke all on public.produtos_credito from anon, authenticated;
grant select on public.produtos_credito to authenticated;
grant update (
  codigo, nome, descricao, activo, metodo_amortizacao, periodicidade,
  taxa_mensal, prazo_min, prazo_max, montante_min, montante_max, exige_garantia
) on public.produtos_credito to authenticated;
drop policy if exists "produtos_credito: criar" on public.produtos_credito;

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
  v_pagamento public.pagamentos%rowtype;
begin
  v_inst := private.auth_instituicao_id();
  if auth.uid() is null or not private.pode_escrever(v_inst, 'pagamentos.criar') then
    raise exception 'Sem permissão para registar pagamentos.';
  end if;
  if p_valor is null or p_valor <= 0 or p_valor <> round(p_valor, 2) then
    raise exception 'O valor do pagamento deve ser positivo e ter no máximo duas casas decimais.';
  end if;
  if p_data_pagamento is null or p_data_pagamento > current_date then
    raise exception 'A data do pagamento não pode estar no futuro.';
  end if;
  if coalesce(btrim(p_comprovativo_path), '') = ''
     or p_comprovativo_path not like v_inst::text || '/pagamentos/' || p_emprestimo_id::text || '/%' then
    raise exception 'Carregue um comprovativo válido para este empréstimo.';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'documentos' and o.name = p_comprovativo_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.';
  end if;
  if p_chave_idempotencia is not null
     and (length(p_chave_idempotencia) > 128 or length(btrim(p_chave_idempotencia)) = 0) then
    raise exception 'Chave de idempotência inválida.';
  end if;

  if not exists (
    select 1 from public.emprestimos e
    where e.id = p_emprestimo_id
      and e.instituicao_id = v_inst
      and e.estado in ('desembolsado', 'activo')
  ) then
    raise exception 'Empréstimo não elegível para pagamento.';
  end if;

  insert into public.pagamentos (
    instituicao_id, emprestimo_id, tipo, estado, valor, data_pagamento,
    referencia_externa, comprovativo_path, nome_ficheiro, chave_idempotencia
  ) values (
    v_inst, p_emprestimo_id, 'normal', 'pendente', p_valor, p_data_pagamento,
    p_referencia_externa, p_comprovativo_path, p_nome_ficheiro, p_chave_idempotencia
  )
  on conflict (instituicao_id, chave_idempotencia)
    where chave_idempotencia is not null
    do nothing
  returning id into v_id;

  if v_id is null then
    select * into v_pagamento from public.pagamentos
    where instituicao_id = v_inst
      and chave_idempotencia = p_chave_idempotencia;
    if v_pagamento.emprestimo_id is distinct from p_emprestimo_id
       or v_pagamento.valor is distinct from p_valor
       or v_pagamento.data_pagamento is distinct from p_data_pagamento
       or v_pagamento.referencia_externa is distinct from p_referencia_externa then
      raise exception 'A chave de idempotência já foi usada para outro pagamento.';
    end if;
    return v_pagamento.id;
  end if;

  return v_id;
end;
$$;
revoke all on function public.registar_pagamento(uuid,numeric,date,text,text,text,text) from public;
revoke all on function public.registar_pagamento(uuid,numeric,date,text,text,text,text) from anon;
grant execute on function public.registar_pagamento(uuid,numeric,date,text,text,text,text) to authenticated;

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
    and s.instituicao_id = v_pag.instituicao_id;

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

create trigger pagamentos_auditoria after insert or update or delete on public.pagamentos
  for each row execute function private.registar_auditoria();
create trigger pagamento_alocacoes_auditoria after insert or update or delete on public.pagamento_alocacoes
  for each row execute function private.registar_auditoria();
create trigger recibos_auditoria after insert or update or delete on public.recibos
  for each row execute function private.registar_auditoria();
create trigger renegociacoes_auditoria after insert or update or delete on public.renegociacoes
  for each row execute function private.registar_auditoria();

alter table public.pagamentos enable row level security;
alter table public.pagamento_alocacoes enable row level security;
alter table public.recibos enable row level security;
alter table public.renegociacoes enable row level security;

create policy "pagamentos: ler" on public.pagamentos for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.pode_ler(instituicao_id, 'pagamentos.ler'));

create policy "pagamento_alocacoes: ler" on public.pagamento_alocacoes for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.pode_ler(instituicao_id, 'pagamentos.ler'));

create policy "recibos: ler" on public.recibos for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.pode_ler(instituicao_id, 'pagamentos.ler'));

create policy "renegociacoes: ler" on public.renegociacoes for select to authenticated
  using (instituicao_id = private.auth_instituicao_id()
    and private.pode_ler(instituicao_id, 'renegociacoes.ler'));

drop policy if exists "documentos: ler da instituição" on storage.objects;
create policy "documentos: ler da instituição" on storage.objects for select to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (
      (storage.foldername(name))[2] = 'pagamentos'
      and (select private.pode_ler(private.auth_instituicao_id(), 'pagamentos.ler'))
      or (storage.foldername(name))[2] <> 'pagamentos'
      and (select private.pode_ler(private.auth_instituicao_id(), 'documentos.ler'))
    )
  );

drop policy if exists "documentos: carregar na instituição" on storage.objects;
create policy "documentos: carregar na instituição" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (
      ((storage.foldername(name))[2] in ('clientes', 'grupos')
        and (select private.pode_escrever(private.auth_instituicao_id(), 'documentos.criar')))
      or ((storage.foldername(name))[2] = 'garantias'
        and (select private.pode_escrever(private.auth_instituicao_id(), 'emprestimos.editar')))
      or ((storage.foldername(name))[2] = 'pagamentos'
        and (select private.pode_escrever(private.auth_instituicao_id(), 'pagamentos.criar'))
        and exists (
          select 1 from public.emprestimos e
          where e.id::text = (storage.foldername(name))[3]
            and e.instituicao_id = private.auth_instituicao_id()
            and e.estado = 'activo'
        ))
    )
  );

drop policy if exists "documentos: apagar não verificados" on storage.objects;
create policy "documentos: apagar não verificados" on storage.objects for delete to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (storage.foldername(name))[2] in ('clientes', 'grupos', 'garantias')
    and (
      (storage.foldername(name))[2] = 'garantias'
      and (select private.pode_escrever(private.auth_instituicao_id(), 'emprestimos.editar'))
      or (storage.foldername(name))[2] in ('clientes', 'grupos')
      and (select private.pode_escrever(private.auth_instituicao_id(), 'documentos.editar'))
    )
    and not exists (select 1 from public.cliente_documentos d where d.ficheiro_path = name and d.verificado_em is not null)
    and not exists (select 1 from public.grupo_documentos d where d.ficheiro_path = name and d.verificado_em is not null)
    and not exists (select 1 from public.garantias g where g.ficheiro_path = name)
  );

create policy "pagamentos: apagar comprovativo órfão" on storage.objects for delete to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (storage.foldername(name))[2] = 'pagamentos'
    and (select private.pode_escrever(private.auth_instituicao_id(), 'pagamentos.criar'))
    and not exists (select 1 from public.pagamentos p where p.comprovativo_path = name)
  );
