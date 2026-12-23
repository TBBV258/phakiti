-- =============================================================================
-- Phakiti — Fase 1: núcleo, acesso, licenças, dispositivos e auditoria
--
-- Tabelas: instituicoes, perfis, papeis_permissoes, licencas, avisos_licenca,
--          dispositivos, sessoes_dispositivo, auditoria
-- Funções: private.auth_instituicao_id(), private.auth_perfil(),
--          private.tem_permissao(text), private.dispositivo_valido(),
--          private.licenca_activa()
-- Isolamento multi-instituição por instituicao_id + RLS em todas as tabelas.
--
-- As funções auxiliares ficam no schema "private" (não exposto pela Data API),
-- são security definer com search_path vazio e lêem sempre o estado actual da
-- base (não dependem de claims do JWT, que podem estar desactualizados).
-- =============================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------

create type public.papel as enum (
  'admin', 'gestor', 'oficial', 'caixa', 'contabilista', 'auditor', 'reclamacoes', 'super_admin'
);

create type public.estado_instituicao as enum ('activa', 'suspensa', 'encerrada');
create type public.estado_licenca as enum ('trial', 'activa', 'expirada', 'suspensa');
create type public.tipo_dispositivo as enum ('pc', 'telemovel', 'tablet');
create type public.estado_dispositivo as enum ('activo', 'pendente', 'revogado');
create type public.canal_aviso as enum ('app', 'email', 'sms');

-- -----------------------------------------------------------------------------
-- Tabelas
-- -----------------------------------------------------------------------------

create table public.instituicoes (
  id                 uuid primary key default gen_random_uuid(),
  nome               text not null,
  nuit               text unique,
  nr_registo_bm      text,
  certificado_bm_url text,
  morada             text,
  contacto           text,
  estado             public.estado_instituicao not null default 'activa',
  configuracoes      jsonb not null default '{}'::jsonb,
  criado_em          timestamptz not null default now(),
  actualizado_em     timestamptz not null default now()
);

create table public.perfis (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  instituicao_id uuid references public.instituicoes (id) on delete restrict,
  nome           text not null,
  papel          public.papel not null,
  activo         boolean not null default true,
  criado_em      timestamptz not null default now(),
  actualizado_em timestamptz not null default now(),
  -- super_admin fica fora das instituições; todos os outros pertencem a uma
  constraint perfis_instituicao_coerente check ((papel = 'super_admin') = (instituicao_id is null)),
  constraint perfis_user_instituicao_uk unique (user_id, instituicao_id)
);

create index perfis_instituicao_id_idx on public.perfis (instituicao_id);

-- Matriz global papel → permissão (secção 8 do plano)
create table public.papeis_permissoes (
  papel     public.papel not null,
  permissao text not null,
  primary key (papel, permissao)
);

create table public.licencas (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null unique,
  instituicao_id   uuid not null,
  estado           public.estado_licenca not null default 'trial',
  inicio           timestamptz not null default now(),
  fim              timestamptz,
  trial_fim        timestamptz not null default (now() + interval '45 days'),
  limite_pc        smallint not null default 1 check (limite_pc >= 0),
  limite_telemovel smallint not null default 2 check (limite_telemovel >= 0),
  limite_tablet    smallint not null default 1 check (limite_tablet >= 0),
  criado_em        timestamptz not null default now(),
  actualizado_em   timestamptz not null default now(),
  -- garante que a licença pertence à mesma instituição do perfil
  foreign key (user_id, instituicao_id)
    references public.perfis (user_id, instituicao_id) on delete cascade
);

create index licencas_instituicao_id_idx on public.licencas (instituicao_id);

create table public.avisos_licenca (
  id              uuid primary key default gen_random_uuid(),
  licenca_id      uuid not null references public.licencas (id) on delete cascade,
  instituicao_id  uuid not null references public.instituicoes (id) on delete cascade,
  dias_restantes  smallint not null check (dias_restantes in (30, 15, 5, 3, 1)),
  canal           public.canal_aviso not null,
  enviado_em      timestamptz not null default now(),
  -- evita repetir o mesmo aviso
  unique (licenca_id, dias_restantes, canal)
);

create index avisos_licenca_instituicao_id_idx on public.avisos_licenca (instituicao_id);

create table public.dispositivos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.perfis (user_id) on delete cascade,
  -- nulo apenas para dispositivos de super_admin
  instituicao_id  uuid references public.instituicoes (id) on delete cascade,
  tipo            public.tipo_dispositivo not null,
  device_key_hash text not null,
  nome            text not null,
  estado          public.estado_dispositivo not null default 'pendente',
  registado_em    timestamptz not null default now(),
  ultimo_acesso   timestamptz,
  actualizado_em  timestamptz not null default now(),
  unique (user_id, device_key_hash),
  foreign key (user_id, instituicao_id)
    references public.perfis (user_id, instituicao_id) on delete cascade
);

create index dispositivos_user_tipo_idx on public.dispositivos (user_id, tipo) where estado <> 'revogado';
create index dispositivos_instituicao_id_idx on public.dispositivos (instituicao_id);

-- Liga cada sessão do Supabase Auth (claim session_id do JWT) ao dispositivo
-- validado pela Edge Function registar_dispositivo. Escrita só via service role.
create table public.sessoes_dispositivo (
  session_id     uuid primary key,
  dispositivo_id uuid not null references public.dispositivos (id) on delete cascade,
  user_id        uuid not null references public.perfis (user_id) on delete cascade,
  criado_em      timestamptz not null default now()
);

create index sessoes_dispositivo_dispositivo_id_idx on public.sessoes_dispositivo (dispositivo_id);
create index sessoes_dispositivo_user_id_idx on public.sessoes_dispositivo (user_id);

-- Registo append-only, preenchido apenas por triggers
create table public.auditoria (
  id             bigint generated always as identity primary key,
  instituicao_id uuid,
  user_id        uuid,
  device_id      uuid,
  tabela         text not null,
  registo_id     text,
  accao          text not null check (accao in ('insert', 'update', 'delete')),
  antes          jsonb,
  depois         jsonb,
  criado_em      timestamptz not null default now()
);

create index auditoria_instituicao_criado_idx on public.auditoria (instituicao_id, criado_em desc);
create index auditoria_tabela_registo_idx on public.auditoria (tabela, registo_id);

-- -----------------------------------------------------------------------------
-- Funções de segurança (usadas nas políticas RLS)
-- -----------------------------------------------------------------------------

create or replace function private.auth_instituicao_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select p.instituicao_id
  from public.perfis p
  where p.user_id = (select auth.uid()) and p.activo;
$$;

create or replace function private.auth_perfil()
returns public.papel
language sql stable security definer
set search_path = ''
as $$
  select p.papel
  from public.perfis p
  where p.user_id = (select auth.uid()) and p.activo;
$$;

create or replace function private.e_super_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.auth_perfil() = 'super_admin', false);
$$;

create or replace function private.tem_permissao(p_permissao text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.perfis p
    join public.papeis_permissoes pp on pp.papel = p.papel
    where p.user_id = (select auth.uid())
      and p.activo
      and pp.permissao = p_permissao
  );
$$;

-- Dispositivo associado à sessão actual (nulo se a sessão não estiver ligada)
create or replace function private.auth_dispositivo_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select s.dispositivo_id
  from public.sessoes_dispositivo s
  where s.session_id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
    and s.user_id = (select auth.uid());
$$;

create or replace function private.dispositivo_valido()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.sessoes_dispositivo s
    join public.dispositivos d on d.id = s.dispositivo_id
    where s.session_id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
      and s.user_id = (select auth.uid())
      and d.user_id = (select auth.uid())
      and d.estado = 'activo'
  );
$$;

create or replace function private.licenca_activa()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.licencas l
    where l.user_id = (select auth.uid())
      and (
        (l.estado = 'trial' and now() < l.trial_fim)
        or (l.estado = 'activa' and (l.fim is null or now() < l.fim))
      )
  );
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.auth_instituicao_id(),
  private.auth_perfil(),
  private.e_super_admin(),
  private.tem_permissao(text),
  private.auth_dispositivo_id(),
  private.dispositivo_valido(),
  private.licenca_activa()
to authenticated;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

create or replace function private.definir_actualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_em := now();
  return new;
end;
$$;

create trigger instituicoes_actualizado_em before update on public.instituicoes
  for each row execute function private.definir_actualizado_em();
create trigger perfis_actualizado_em before update on public.perfis
  for each row execute function private.definir_actualizado_em();
create trigger licencas_actualizado_em before update on public.licencas
  for each row execute function private.definir_actualizado_em();
create trigger dispositivos_actualizado_em before update on public.dispositivos
  for each row execute function private.definir_actualizado_em();

-- Cria a licença trial de cada novo utilizador de uma instituição.
-- O trial alinha com o da instituição (o primeiro utilizador abre os 45 dias).
-- TODO(confirmar): trial por instituição vs. por utilizador.
create or replace function private.criar_licenca_trial()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_trial_fim timestamptz;
begin
  if new.instituicao_id is null then
    return new;
  end if;

  select min(l.trial_fim) into v_trial_fim
  from public.licencas l
  where l.instituicao_id = new.instituicao_id;

  insert into public.licencas (user_id, instituicao_id, trial_fim)
  values (new.user_id, new.instituicao_id, coalesce(v_trial_fim, now() + interval '45 days'))
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger perfis_criar_licenca after insert on public.perfis
  for each row execute function private.criar_licenca_trial();

-- Limite de dispositivos por tipo (1 PC, 2 telemóveis, 1 tablet por omissão).
-- A Edge Function valida primeiro; isto é a defesa na base de dados.
create or replace function private.validar_limite_dispositivos()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_limite int;
  v_usados int;
begin
  if new.estado = 'revogado' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.estado <> 'revogado' and old.tipo = new.tipo then
    return new;
  end if;

  -- bloqueia a licença para serializar registos concorrentes do mesmo utilizador
  select case new.tipo
           when 'pc' then l.limite_pc
           when 'telemovel' then l.limite_telemovel
           else l.limite_tablet
         end
    into v_limite
  from public.licencas l
  where l.user_id = new.user_id
  for update;

  if v_limite is null then
    -- super_admin não tem licença: aplica os limites por omissão
    v_limite := case new.tipo when 'telemovel' then 2 else 1 end;
  end if;

  select count(*) into v_usados
  from public.dispositivos d
  where d.user_id = new.user_id
    and d.tipo = new.tipo
    and d.estado <> 'revogado'
    and d.id <> new.id;

  if v_usados >= v_limite then
    raise exception using
      errcode = 'P0001',
      message = format('Limite de dispositivos do tipo %s atingido (%s).', new.tipo, v_limite);
  end if;

  return new;
end;
$$;

create trigger dispositivos_limite before insert or update of estado, tipo on public.dispositivos
  for each row execute function private.validar_limite_dispositivos();

-- Auditoria genérica: utilizador, dispositivo, antes e depois
create or replace function private.registar_auditoria()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_antes  jsonb;
  v_depois jsonb;
  v_registo jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_antes := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_depois := to_jsonb(new);
  end if;
  v_registo := coalesce(v_depois, v_antes);

  insert into public.auditoria (instituicao_id, user_id, device_id, tabela, registo_id, accao, antes, depois)
  values (
    case when tg_table_name = 'instituicoes'
         then (v_registo ->> 'id')::uuid
         else (v_registo ->> 'instituicao_id')::uuid
    end,
    auth.uid(),
    private.auth_dispositivo_id(),
    tg_table_name,
    coalesce(v_registo ->> 'id', v_registo ->> 'user_id'),
    lower(tg_op),
    v_antes,
    v_depois
  );

  return null;
end;
$$;

create trigger instituicoes_auditoria after insert or update or delete on public.instituicoes
  for each row execute function private.registar_auditoria();
create trigger perfis_auditoria after insert or update or delete on public.perfis
  for each row execute function private.registar_auditoria();
create trigger licencas_auditoria after insert or update or delete on public.licencas
  for each row execute function private.registar_auditoria();
create trigger dispositivos_auditoria after insert or update or delete on public.dispositivos
  for each row execute function private.registar_auditoria();

-- -----------------------------------------------------------------------------
-- Privilégios: anon sem acesso; authenticated só o que as políticas permitem
-- -----------------------------------------------------------------------------

revoke all on
  public.instituicoes, public.perfis, public.papeis_permissoes, public.licencas,
  public.avisos_licenca, public.dispositivos, public.sessoes_dispositivo, public.auditoria
from anon, authenticated;

grant select on
  public.instituicoes, public.perfis, public.papeis_permissoes, public.licencas,
  public.avisos_licenca, public.dispositivos, public.sessoes_dispositivo, public.auditoria
to authenticated;

-- O admin edita os dados da instituição, mas não o estado (só super_admin via service role)
grant update (nome, nuit, nr_registo_bm, certificado_bm_url, morada, contacto, configuracoes)
  on public.instituicoes to authenticated;
grant insert (user_id, instituicao_id, nome, papel, activo) on public.perfis to authenticated;
grant update (nome, papel, activo) on public.perfis to authenticated;
grant update (nome, estado) on public.dispositivos to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.instituicoes        enable row level security;
alter table public.perfis              enable row level security;
alter table public.papeis_permissoes   enable row level security;
alter table public.licencas            enable row level security;
alter table public.avisos_licenca      enable row level security;
alter table public.dispositivos        enable row level security;
alter table public.sessoes_dispositivo enable row level security;
alter table public.auditoria           enable row level security;

-- instituicoes
create policy "instituicoes: ler a própria" on public.instituicoes
  for select to authenticated
  using (id = (select private.auth_instituicao_id()) or (select private.e_super_admin()));

create policy "instituicoes: admin edita a própria" on public.instituicoes
  for update to authenticated
  using (
    id = (select private.auth_instituicao_id())
    and (select private.tem_permissao('configuracoes.editar'))
    and (select private.dispositivo_valido())
  )
  with check (id = (select private.auth_instituicao_id()));

-- perfis
create policy "perfis: ler o próprio e os da instituição" on public.perfis
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      instituicao_id = (select private.auth_instituicao_id())
      and (select private.tem_permissao('utilizadores.ler'))
    )
    or (select private.e_super_admin())
  );

create policy "perfis: admin cria na instituição" on public.perfis
  for insert to authenticated
  with check (
    instituicao_id = (select private.auth_instituicao_id())
    and papel <> 'super_admin'
    and (select private.tem_permissao('utilizadores.criar'))
    and (select private.dispositivo_valido())
    and (select private.licenca_activa())
  );

create policy "perfis: admin edita na instituição" on public.perfis
  for update to authenticated
  using (
    instituicao_id = (select private.auth_instituicao_id())
    and (select private.tem_permissao('utilizadores.editar'))
    and (select private.dispositivo_valido())
  )
  with check (
    instituicao_id = (select private.auth_instituicao_id())
    and papel <> 'super_admin'
  );

-- papeis_permissoes: catálogo de leitura para todos os autenticados
create policy "papeis_permissoes: leitura" on public.papeis_permissoes
  for select to authenticated
  using (true);

-- licencas (escrita só via service role / super_admin em Edge Function)
create policy "licencas: ler a própria e as da instituição" on public.licencas
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      instituicao_id = (select private.auth_instituicao_id())
      and (select private.tem_permissao('utilizadores.ler'))
    )
    or (select private.e_super_admin())
  );

-- avisos_licenca
create policy "avisos_licenca: ler os próprios e os da instituição" on public.avisos_licenca
  for select to authenticated
  using (
    (
      instituicao_id = (select private.auth_instituicao_id())
      and (
        (select private.tem_permissao('utilizadores.ler'))
        or exists (
          select 1 from public.licencas l
          where l.id = avisos_licenca.licenca_id and l.user_id = (select auth.uid())
        )
      )
    )
    or (select private.e_super_admin())
  );

-- dispositivos (registo só pela Edge Function registar_dispositivo)
create policy "dispositivos: ler os próprios e os da instituição" on public.dispositivos
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      instituicao_id = (select private.auth_instituicao_id())
      and (select private.tem_permissao('utilizadores.ler'))
    )
    or (select private.e_super_admin())
  );

create policy "dispositivos: utilizador revoga o próprio" on public.dispositivos
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and estado = 'revogado');

create policy "dispositivos: admin gere os da instituição" on public.dispositivos
  for update to authenticated
  using (
    instituicao_id = (select private.auth_instituicao_id())
    and (select private.tem_permissao('utilizadores.editar'))
    and (select private.dispositivo_valido())
  )
  with check (instituicao_id = (select private.auth_instituicao_id()));

-- sessoes_dispositivo
create policy "sessoes_dispositivo: ler as próprias" on public.sessoes_dispositivo
  for select to authenticated
  using (user_id = (select auth.uid()));

-- auditoria (sem políticas de escrita: append-only via trigger)
create policy "auditoria: ler a da instituição" on public.auditoria
  for select to authenticated
  using (
    (
      instituicao_id = (select private.auth_instituicao_id())
      and (select private.tem_permissao('auditoria.ler'))
      and (select private.dispositivo_valido())
    )
    or (select private.e_super_admin())
  );

-- -----------------------------------------------------------------------------
-- Auth Hook: adiciona instituicao_id, perfil e device_id ao JWT (uso no frontend;
-- as políticas RLS não dependem destes claims). Activar em
-- Dashboard → Authentication → Hooks → Customize Access Token.
-- -----------------------------------------------------------------------------

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_claims         jsonb := event -> 'claims';
  v_instituicao_id uuid;
  v_papel          public.papel;
  v_device_id      uuid;
begin
  select p.instituicao_id, p.papel
    into v_instituicao_id, v_papel
  from public.perfis p
  where p.user_id = (event ->> 'user_id')::uuid and p.activo;

  select s.dispositivo_id
    into v_device_id
  from public.sessoes_dispositivo s
  join public.dispositivos d on d.id = s.dispositivo_id
  where s.session_id = nullif(v_claims ->> 'session_id', '')::uuid
    and d.estado = 'activo';

  v_claims := v_claims
    || jsonb_build_object(
         'instituicao_id', v_instituicao_id,
         'perfil', v_papel,
         'device_id', v_device_id
       );

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;

grant select on public.perfis, public.sessoes_dispositivo, public.dispositivos to supabase_auth_admin;

create policy "perfis: auth hook" on public.perfis
  for select to supabase_auth_admin using (true);
create policy "sessoes_dispositivo: auth hook" on public.sessoes_dispositivo
  for select to supabase_auth_admin using (true);
create policy "dispositivos: auth hook" on public.dispositivos
  for select to supabase_auth_admin using (true);

-- -----------------------------------------------------------------------------
-- Matriz de permissões (secção 8). Alçadas (limites de aprovação) ficam nas
-- configurações da instituição e são verificadas nas fases seguintes.
-- -----------------------------------------------------------------------------

insert into public.papeis_permissoes (papel, permissao)
select unnest(v.papeis)::public.papel, v.permissao
from (values
  ('clientes.criar',          '{admin,oficial}'::text[]),
  ('clientes.ler',            '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('clientes.editar',         '{admin,gestor,oficial}'),
  ('documentos.criar',        '{admin,oficial}'),
  ('documentos.ler',          '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('documentos.editar',       '{admin,oficial}'),
  ('configuracoes.criar',     '{admin}'),
  ('configuracoes.ler',       '{admin,gestor,oficial,contabilista,auditor}'),
  ('configuracoes.editar',    '{admin}'),
  ('emprestimos.criar',       '{admin,gestor,oficial}'),
  ('emprestimos.ler',         '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('emprestimos.editar',      '{admin,gestor}'),
  ('emprestimos.aprovar',     '{admin,gestor}'),
  ('garantias.criar',         '{admin,gestor,oficial}'),
  ('garantias.ler',           '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('garantias.editar',        '{admin,gestor}'),
  ('pagamentos.criar',        '{admin,gestor,oficial,caixa}'),
  ('pagamentos.ler',          '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('pagamentos.confirmar',    '{admin,caixa,contabilista}'),
  ('renegociacoes.propor',    '{oficial}'),
  ('renegociacoes.ler',       '{admin,gestor,oficial,auditor}'),
  ('renegociacoes.aprovar',   '{admin,gestor}'),
  ('abates.ler',              '{admin,contabilista,auditor}'),
  ('abates.aprovar',          '{admin,contabilista}'),
  ('cobrancas.criar',         '{admin,gestor,oficial}'),
  ('cobrancas.ler',           '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('cobrancas.editar',        '{admin,gestor,oficial}'),
  ('reclamacoes.criar',       '{reclamacoes}'),
  ('reclamacoes.ler',         '{admin,auditor,reclamacoes}'),
  ('reclamacoes.editar',      '{reclamacoes}'),
  ('relatorios.ler',          '{admin,gestor,oficial,caixa,contabilista,auditor}'),
  ('relatorios.reclamacoes',  '{admin,auditor,reclamacoes}'),
  ('utilizadores.criar',      '{admin}'),
  ('utilizadores.ler',        '{admin}'),
  ('utilizadores.editar',     '{admin}'),
  ('auditoria.ler',           '{admin,auditor}')
) as v(permissao, papeis);
