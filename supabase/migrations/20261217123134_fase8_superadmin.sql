-- =============================================================================
-- Fase 8: Super Admin — pagamentos de licença com comprovativo, tickets de
-- suporte, libertação de dispositivos e métricas globais.
--
-- O super_admin continua sem ler dados de clientes: só totais, licenças,
-- dispositivos (nome/tipo/estado), pagamentos de licença e tickets.
-- TODO(confirmar): preço da licença por utilizador/mês e meios de pagamento aceites.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Pagamentos de licença
-- -----------------------------------------------------------------------------
create type public.estado_pagamento_licenca as enum ('pendente', 'aprovado', 'rejeitado');
create type public.metodo_pagamento_licenca as enum ('mpesa', 'emola', 'mkesh', 'transferencia', 'deposito', 'outro');

create table public.pagamentos_licenca (
  id                uuid primary key default gen_random_uuid(),
  instituicao_id    uuid not null references public.instituicoes (id) on delete restrict,
  licencas          uuid[] not null check (cardinality(licencas) between 1 and 200),
  meses             integer not null check (meses between 1 and 24),
  valor             numeric(18,2) not null check (valor > 0),
  metodo            public.metodo_pagamento_licenca not null,
  referencia        text,
  data_pagamento    date not null,
  comprovativo_path text not null,
  nome_ficheiro     text,
  observacoes       text,
  estado            public.estado_pagamento_licenca not null default 'pendente',
  motivo_rejeicao   text,
  submetido_por     uuid default auth.uid() references auth.users (id) on delete set null,
  decidido_por      uuid references auth.users (id) on delete set null,
  decidido_em       timestamptz,
  criado_em         timestamptz not null default now(),
  constraint pagamentos_licenca_caminho_ck check (comprovativo_path like instituicao_id::text || '/licencas/%'),
  constraint pagamentos_licenca_rejeicao_ck check (estado <> 'rejeitado' or length(trim(coalesce(motivo_rejeicao, ''))) >= 5)
);
create index pagamentos_licenca_estado_idx on public.pagamentos_licenca (estado, criado_em desc);
create index pagamentos_licenca_instituicao_idx on public.pagamentos_licenca (instituicao_id, criado_em desc);

create trigger pagamentos_licenca_auditoria after insert or update or delete on public.pagamentos_licenca
  for each row execute function private.registar_auditoria();

revoke all on public.pagamentos_licenca from anon, authenticated;
grant select on public.pagamentos_licenca to authenticated;
alter table public.pagamentos_licenca enable row level security;
create policy "pagamentos_licenca: ler" on public.pagamentos_licenca for select to authenticated
  using (
    ((instituicao_id = (select private.auth_instituicao_id())) and (select private.tem_permissao('utilizadores.ler')))
    or (select private.e_super_admin())
  );

-- Comprovativos: <instituicao>/licencas/<pagamento>/<ficheiro>. O administrador
-- carrega mesmo com a licença expirada (é precisamente para a renovar).
create policy "licencas: carregar comprovativo" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (storage.foldername(name))[2] = 'licencas'
    and (select private.tem_permissao('utilizadores.editar'))
    and (select private.dispositivo_valido())
  );
create policy "licencas: super admin lê comprovativos" on storage.objects for select to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[2] = 'licencas'
    and (select private.e_super_admin())
  );
create policy "licencas: apagar comprovativo órfão" on storage.objects for delete to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (storage.foldername(name))[2] = 'licencas'
    and (select private.tem_permissao('utilizadores.editar'))
    and not exists (select 1 from public.pagamentos_licenca p where p.comprovativo_path = objects.name)
  );

create or replace function public.submeter_pagamento_licenca(
  p_id uuid,
  p_licencas uuid[],
  p_meses integer,
  p_valor numeric,
  p_metodo public.metodo_pagamento_licenca,
  p_referencia text,
  p_data_pagamento date,
  p_comprovativo_path text,
  p_nome_ficheiro text,
  p_observacoes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_validas integer;
begin
  -- não exige licença activa: serve para a renovar
  if auth.uid() is null or v_inst is null or not private.tem_permissao('utilizadores.editar')
     or not private.dispositivo_valido() then
    raise exception 'Só o administrador da instituição pode submeter pagamentos de licença.';
  end if;
  if p_licencas is null or cardinality(p_licencas) = 0 then raise exception 'Escolha pelo menos um utilizador.'; end if;
  select count(*) into v_validas from public.licencas l where l.id = any (p_licencas) and l.instituicao_id = v_inst;
  if v_validas <> cardinality(p_licencas) then raise exception 'Há licenças que não pertencem à instituição.'; end if;
  if p_meses is null or p_meses not between 1 and 24 then raise exception 'Indique entre 1 e 24 meses.'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Indique o valor pago.'; end if;
  if p_data_pagamento is null or p_data_pagamento > current_date then raise exception 'A data do pagamento não pode ser no futuro.'; end if;
  if p_comprovativo_path is null or p_comprovativo_path not like v_inst::text || '/licencas/%' then
    raise exception 'Anexe o comprovativo do pagamento.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documentos' and o.name = p_comprovativo_path) then
    raise exception 'O comprovativo não foi encontrado. Carregue-o de novo.';
  end if;
  if exists (select 1 from public.pagamentos_licenca where id = p_id) then
    return p_id; -- reenvio (idempotente)
  end if;

  insert into public.pagamentos_licenca (
    id, instituicao_id, licencas, meses, valor, metodo, referencia, data_pagamento,
    comprovativo_path, nome_ficheiro, observacoes
  ) values (
    coalesce(p_id, gen_random_uuid()), v_inst, p_licencas, p_meses, round(p_valor, 2), p_metodo,
    nullif(trim(coalesce(p_referencia, '')), ''), p_data_pagamento, p_comprovativo_path,
    p_nome_ficheiro, nullif(trim(coalesce(p_observacoes, '')), '')
  )
  returning id into p_id;
  return p_id;
end;
$$;
revoke all on function public.submeter_pagamento_licenca(uuid, uuid[], integer, numeric, public.metodo_pagamento_licenca,
  text, date, text, text, text) from public, anon;
grant execute on function public.submeter_pagamento_licenca(uuid, uuid[], integer, numeric, public.metodo_pagamento_licenca,
  text, date, text, text, text) to authenticated;

-- Aprovar activa/prolonga cada licença por N meses a partir do fim actual (ou de hoje)
create or replace function public.sa_decidir_pagamento_licenca(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.pagamentos_licenca%rowtype;
begin
  if not private.e_super_admin() or not private.dispositivo_valido() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;
  select * into v_p from public.pagamentos_licenca where id = p_id for update;
  if v_p.id is null then raise exception 'Pagamento não encontrado.'; end if;
  if v_p.estado <> 'pendente' then raise exception 'Este pagamento já foi decidido.'; end if;

  if p_aprovar then
    update public.licencas l
      set estado = 'activa',
          fim = (case when l.estado = 'activa' and l.fim is not null and l.fim > now() then l.fim else now() end)
                + make_interval(months => v_p.meses)
      where l.id = any (v_p.licencas) and l.instituicao_id = v_p.instituicao_id;
    update public.pagamentos_licenca
      set estado = 'aprovado', decidido_por = auth.uid(), decidido_em = now()
      where id = p_id;
  else
    if length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Indique o motivo da rejeição.'; end if;
    update public.pagamentos_licenca
      set estado = 'rejeitado', motivo_rejeicao = trim(p_motivo), decidido_por = auth.uid(), decidido_em = now()
      where id = p_id;
  end if;
end;
$$;
revoke all on function public.sa_decidir_pagamento_licenca(uuid, boolean, text) from public, anon;
grant execute on function public.sa_decidir_pagamento_licenca(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Tickets de suporte
-- -----------------------------------------------------------------------------
create type public.estado_ticket as enum ('aberto', 'em_curso', 'aguarda_cliente', 'resolvido', 'fechado');
create type public.prioridade_ticket as enum ('baixa', 'normal', 'alta', 'urgente');
create type public.categoria_ticket as enum ('tecnico', 'licenca', 'dispositivos', 'faturacao', 'formacao', 'outro');

create table public.tickets_suporte (
  id              uuid primary key default gen_random_uuid(),
  instituicao_id  uuid not null references public.instituicoes (id) on delete restrict,
  numero          bigint generated always as identity,
  assunto         text not null check (length(trim(assunto)) >= 5),
  categoria       public.categoria_ticket not null default 'outro',
  prioridade      public.prioridade_ticket not null default 'normal',
  estado          public.estado_ticket not null default 'aberto',
  criado_por      uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em       timestamptz not null default now(),
  actualizado_em  timestamptz not null default now(),
  constraint tickets_id_instituicao_uk unique (id, instituicao_id)
);
create index tickets_estado_idx on public.tickets_suporte (estado, actualizado_em desc);
create index tickets_instituicao_idx on public.tickets_suporte (instituicao_id, actualizado_em desc);

create table public.ticket_mensagens (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       uuid not null,
  instituicao_id  uuid not null,
  autor           uuid default auth.uid() references auth.users (id) on delete set null,
  autor_nome      text,
  do_suporte      boolean not null default false,
  texto           text not null check (length(trim(texto)) >= 2),
  criado_em       timestamptz not null default now(),
  constraint ticket_mensagens_ticket_fk foreign key (ticket_id, instituicao_id)
    references public.tickets_suporte (id, instituicao_id) on delete restrict
);
create index ticket_mensagens_ticket_idx on public.ticket_mensagens (ticket_id, criado_em);

create trigger tickets_suporte_auditoria after insert or update or delete on public.tickets_suporte
  for each row execute function private.registar_auditoria();

revoke all on public.tickets_suporte, public.ticket_mensagens from anon, authenticated;
grant select on public.tickets_suporte, public.ticket_mensagens to authenticated;
alter table public.tickets_suporte enable row level security;
alter table public.ticket_mensagens enable row level security;

-- quem abriu vê os seus; o administrador vê os da instituição; o super_admin vê todos
create policy "tickets: ler" on public.tickets_suporte for select to authenticated
  using (
    (instituicao_id = (select private.auth_instituicao_id())
      and (criado_por = (select auth.uid()) or (select private.tem_permissao('utilizadores.ler'))))
    or (select private.e_super_admin())
  );
create policy "ticket_mensagens: ler" on public.ticket_mensagens for select to authenticated
  using (exists (select 1 from public.tickets_suporte t where t.id = ticket_mensagens.ticket_id))
;

create or replace function public.abrir_ticket(
  p_id uuid,
  p_assunto text,
  p_categoria public.categoria_ticket,
  p_prioridade public.prioridade_ticket,
  p_texto text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
begin
  -- qualquer utilizador da instituição, mesmo com a licença expirada
  if auth.uid() is null or v_inst is null or not private.dispositivo_valido() then
    raise exception 'Sem permissão para abrir pedidos de suporte.';
  end if;
  if length(trim(coalesce(p_assunto, ''))) < 5 then raise exception 'Escreva o assunto (pelo menos 5 caracteres).'; end if;
  if length(trim(coalesce(p_texto, ''))) < 10 then raise exception 'Descreva o problema (pelo menos 10 caracteres).'; end if;
  if exists (select 1 from public.tickets_suporte where id = p_id) then return p_id; end if;
  insert into public.tickets_suporte (id, instituicao_id, assunto, categoria, prioridade)
    values (coalesce(p_id, gen_random_uuid()), v_inst, trim(p_assunto), coalesce(p_categoria, 'outro'), coalesce(p_prioridade, 'normal'))
    returning id into p_id;
  insert into public.ticket_mensagens (ticket_id, instituicao_id, autor_nome, do_suporte, texto)
    values (p_id, v_inst, (select nome from public.perfis where user_id = auth.uid()), false, trim(p_texto));
  return p_id;
end;
$$;
revoke all on function public.abrir_ticket(uuid, text, public.categoria_ticket, public.prioridade_ticket, text) from public, anon;
grant execute on function public.abrir_ticket(uuid, text, public.categoria_ticket, public.prioridade_ticket, text) to authenticated;

create or replace function public.responder_ticket(p_ticket_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tickets_suporte%rowtype;
  v_sa boolean := private.e_super_admin();
begin
  select * into v_t from public.tickets_suporte where id = p_ticket_id for update;
  if v_t.id is null or auth.uid() is null or not private.dispositivo_valido() then
    raise exception 'Pedido de suporte não encontrado.';
  end if;
  if not v_sa and not (
    v_t.instituicao_id = private.auth_instituicao_id()
    and (v_t.criado_por = auth.uid() or private.tem_permissao('utilizadores.ler'))
  ) then
    raise exception 'Pedido de suporte não encontrado.';
  end if;
  if v_t.estado = 'fechado' then raise exception 'O pedido está fechado. Abra um novo.'; end if;
  if length(trim(coalesce(p_texto, ''))) < 2 then raise exception 'Escreva a mensagem.'; end if;

  insert into public.ticket_mensagens (ticket_id, instituicao_id, autor_nome, do_suporte, texto)
    values (v_t.id, v_t.instituicao_id,
            case when v_sa then 'Suporte Phakiti' else (select nome from public.perfis where user_id = auth.uid()) end,
            v_sa, trim(p_texto));
  update public.tickets_suporte
    set estado = case
          when v_sa then (case when v_t.estado in ('aberto', 'em_curso') then 'aguarda_cliente' else v_t.estado end)::public.estado_ticket
          else (case when v_t.estado in ('aguarda_cliente', 'resolvido') then 'em_curso' else v_t.estado end)::public.estado_ticket
        end,
        actualizado_em = now()
    where id = v_t.id;
end;
$$;
revoke all on function public.responder_ticket(uuid, text) from public, anon;
grant execute on function public.responder_ticket(uuid, text) to authenticated;

-- Estado e prioridade: o suporte gere tudo; a instituição só pode fechar o seu pedido
create or replace function public.definir_estado_ticket(
  p_ticket_id uuid,
  p_estado public.estado_ticket,
  p_prioridade public.prioridade_ticket default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tickets_suporte%rowtype;
  v_sa boolean := private.e_super_admin();
begin
  select * into v_t from public.tickets_suporte where id = p_ticket_id for update;
  if v_t.id is null or auth.uid() is null or not private.dispositivo_valido() then
    raise exception 'Pedido de suporte não encontrado.';
  end if;
  if not v_sa then
    if not (v_t.instituicao_id = private.auth_instituicao_id()
            and (v_t.criado_por = auth.uid() or private.tem_permissao('utilizadores.ler'))) then
      raise exception 'Pedido de suporte não encontrado.';
    end if;
    if p_estado <> 'fechado' or p_prioridade is not null then
      raise exception 'Só o suporte altera o estado e a prioridade; pode fechar o seu pedido.';
    end if;
  end if;
  update public.tickets_suporte
    set estado = p_estado, prioridade = coalesce(p_prioridade, prioridade), actualizado_em = now()
    where id = v_t.id;
end;
$$;
revoke all on function public.definir_estado_ticket(uuid, public.estado_ticket, public.prioridade_ticket) from public, anon;
grant execute on function public.definir_estado_ticket(uuid, public.estado_ticket, public.prioridade_ticket) to authenticated;

-- -----------------------------------------------------------------------------
-- Dispositivos: o super_admin liberta vagas a pedido (revoga o dispositivo)
-- -----------------------------------------------------------------------------
create or replace function public.sa_libertar_dispositivo(p_dispositivo_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.e_super_admin() or not private.dispositivo_valido() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Indique o motivo (ex.: pedido do cliente no ticket n.º …).'; end if;
  update public.dispositivos set estado = 'revogado', actualizado_em = now()
    where id = p_dispositivo_id and estado <> 'revogado';
  if not found then raise exception 'Dispositivo não encontrado ou já libertado.'; end if;
  -- motivo fica na auditoria, ligado ao dispositivo
  insert into public.auditoria (instituicao_id, user_id, tabela, registo_id, accao, antes, depois)
    select d.instituicao_id, auth.uid(), 'dispositivos', d.id::text, 'update', null,
           jsonb_build_object('estado', 'revogado', 'libertado_por', 'super_admin', 'motivo', trim(p_motivo))
    from public.dispositivos d where d.id = p_dispositivo_id;
end;
$$;
revoke all on function public.sa_libertar_dispositivo(uuid, text) from public, anon;
grant execute on function public.sa_libertar_dispositivo(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Métricas globais
-- -----------------------------------------------------------------------------
create or replace function public.sa_metricas()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.e_super_admin() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'instituicoes', jsonb_build_object(
      'total', (select count(*) from public.instituicoes),
      'activas', (select count(*) from public.instituicoes where estado = 'activa'),
      'suspensas', (select count(*) from public.instituicoes where estado = 'suspensa'),
      'encerradas', (select count(*) from public.instituicoes where estado = 'encerrada'),
      'novas_30d', (select count(*) from public.instituicoes where criado_em > now() - interval '30 days')
    ),
    'utilizadores', jsonb_build_object(
      'total', (select count(*) from public.perfis where papel <> 'super_admin'),
      'activos', (select count(*) from public.perfis where activo and papel <> 'super_admin'),
      'com_acesso_7d', (select count(distinct d.user_id) from public.dispositivos d where d.ultimo_acesso > now() - interval '7 days'),
      'com_acesso_30d', (select count(distinct d.user_id) from public.dispositivos d where d.ultimo_acesso > now() - interval '30 days')
    ),
    'licencas', jsonb_build_object(
      'trial', (select count(*) from public.licencas where estado = 'trial' and trial_fim > now()),
      'activas', (select count(*) from public.licencas where estado = 'activa' and (fim is null or fim > now())),
      'expiradas', (select count(*) from public.licencas where estado = 'expirada'
                     or (estado = 'trial' and trial_fim <= now()) or (estado = 'activa' and fim <= now())),
      'suspensas', (select count(*) from public.licencas where estado = 'suspensa'),
      'trial_a_terminar_7d', (select count(*) from public.licencas where estado = 'trial' and trial_fim > now() and trial_fim <= now() + interval '7 days'),
      'activas_a_terminar_30d', (select count(*) from public.licencas where estado = 'activa' and fim > now() and fim <= now() + interval '30 days')
    ),
    'receita', jsonb_build_object(
      'mes_actual', coalesce((select sum(valor) from public.pagamentos_licenca where estado = 'aprovado'
                               and date_trunc('month', data_pagamento) = date_trunc('month', current_date)), 0),
      'ultimos_12m', coalesce((select sum(valor) from public.pagamentos_licenca where estado = 'aprovado'
                                and data_pagamento > current_date - interval '12 months'), 0),
      'pendente_valor', coalesce((select sum(valor) from public.pagamentos_licenca where estado = 'pendente'), 0),
      'pendentes', (select count(*) from public.pagamentos_licenca where estado = 'pendente'),
      'por_mes', coalesce((
        select jsonb_agg(jsonb_build_object('mes', mes, 'valor', valor) order by mes)
        from (
          select to_char(date_trunc('month', data_pagamento), 'YYYY-MM') mes, sum(valor) valor
          from public.pagamentos_licenca
          where estado = 'aprovado' and data_pagamento > current_date - interval '12 months'
          group by 1
        ) x), '[]'::jsonb)
    ),
    'tickets', jsonb_build_object(
      'abertos', (select count(*) from public.tickets_suporte where estado in ('aberto', 'em_curso')),
      'aguarda_cliente', (select count(*) from public.tickets_suporte where estado = 'aguarda_cliente'),
      'urgentes', (select count(*) from public.tickets_suporte where estado in ('aberto', 'em_curso') and prioridade in ('alta', 'urgente'))
    ),
    'dispositivos', jsonb_build_object(
      'activos', (select count(*) from public.dispositivos where estado = 'activo'),
      'pendentes', (select count(*) from public.dispositivos where estado = 'pendente')
    ),
    'carteira', jsonb_build_object(
      'emprestimos_activos', (select count(*) from public.emprestimos where estado = 'activo'),
      'capital_desembolsado_activo', coalesce((select sum(valor_principal) from public.emprestimos where estado = 'activo'), 0),
      'clientes', (select count(*) from public.clientes)
    )
  );
end;
$$;
revoke all on function public.sa_metricas() from public, anon;
grant execute on function public.sa_metricas() to authenticated;

-- Lista de pagamentos de licença para o super_admin (com o nome da instituição e dos utilizadores)
create or replace function public.sa_pagamentos_licenca(p_estado public.estado_pagamento_licenca default null)
returns table (
  id uuid, instituicao_id uuid, instituicao_nome text, utilizadores text[], meses integer, valor numeric,
  metodo public.metodo_pagamento_licenca, referencia text, data_pagamento date, comprovativo_path text,
  nome_ficheiro text, observacoes text, estado public.estado_pagamento_licenca, motivo_rejeicao text,
  decidido_em timestamptz, criado_em timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.e_super_admin() then
    raise exception 'Acesso reservado ao Super Admin' using errcode = '42501';
  end if;
  return query
  select p.id, p.instituicao_id, i.nome,
         array(select coalesce(pf.nome, 'Utilizador') from public.licencas l
               left join public.perfis pf on pf.user_id = l.user_id
               where l.id = any (p.licencas) order by pf.nome),
         p.meses, p.valor, p.metodo, p.referencia, p.data_pagamento, p.comprovativo_path, p.nome_ficheiro,
         p.observacoes, p.estado, p.motivo_rejeicao, p.decidido_em, p.criado_em
  from public.pagamentos_licenca p
  join public.instituicoes i on i.id = p.instituicao_id
  where p_estado is null or p.estado = p_estado
  order by (p.estado = 'pendente') desc, p.criado_em desc
  limit 500;
end;
$$;
revoke all on function public.sa_pagamentos_licenca(public.estado_pagamento_licenca) from public, anon;
grant execute on function public.sa_pagamentos_licenca(public.estado_pagamento_licenca) to authenticated;
