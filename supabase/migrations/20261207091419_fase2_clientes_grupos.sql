-- =============================================================================
-- Phakiti — Fase 2: clientes, documentos, referências e grupos solidários
--
-- Tabelas: clientes, cliente_documentos, cliente_referencias, grupos,
--          grupo_membros, grupo_documentos
-- Storage: bucket privado "documentos", caminho <instituicao_id>/<clientes|grupos>/<id>/<ficheiro>
-- Funções: public.documentos_cliente_em_falta(cliente, valor)
--
-- Isolamento: instituicao_id em todas as tabelas + FKs compostas (id, instituicao_id)
-- que impedem ligar registos de instituições diferentes, mesmo via service role.
-- Acesso a dados de negócio exige dispositivo válido; escrita exige licença activa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------

create type public.estado_cliente as enum ('activo', 'inactivo', 'bloqueado');
create type public.estado_civil as enum ('solteiro', 'casado', 'uniao_facto', 'divorciado', 'viuvo');
create type public.genero as enum ('feminino', 'masculino');
create type public.risco_cliente as enum ('baixo', 'medio', 'alto');
create type public.tipo_documento_cliente as enum (
  'bi', 'nuit', 'declaracao_bairro', 'registo_criminal', 'prova_bens', 'comprovativo_rendimento', 'outro'
);
create type public.estado_grupo as enum ('em_formacao', 'activo', 'inactivo');
create type public.papel_membro_grupo as enum ('representante', 'secretario', 'tesoureiro', 'membro');
create type public.tipo_documento_grupo as enum ('acta_constituicao', 'termo_solidario', 'outro');

-- -----------------------------------------------------------------------------
-- Clientes (pessoas singulares)
-- -----------------------------------------------------------------------------

create table public.clientes (
  -- uuid gerado no cliente (offline/idempotência); o default serve só de reserva
  id                   uuid primary key default gen_random_uuid(),
  instituicao_id       uuid not null default private.auth_instituicao_id()
                         references public.instituicoes (id) on delete restrict,
  nome                 text not null check (length(btrim(nome)) between 3 and 200),
  genero               public.genero,
  data_nascimento      date check (data_nascimento > date '1900-01-01'),
  estado_civil         public.estado_civil,
  -- BI moçambicano: 12 dígitos + letra. TODO(confirmar) formatos de BI antigos/estrangeiros
  bi_numero            text not null check (bi_numero ~ '^\d{12}[A-Z]$'),
  bi_validade          date,
  nuit                 text check (nuit ~ '^\d{9}$'),
  telefone             text not null check (telefone ~ '^\+258 ?8[2-7]\d{7}$'),
  telefone_alternativo text check (telefone_alternativo ~ '^\+258 ?8[2-7]\d{7}$'),
  email                text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  provincia            text,
  distrito             text,
  bairro               text,
  morada               text,
  actividade           text,
  local_trabalho       text,
  rendimento_declarado numeric(18,2) check (rendimento_declarado >= 0),
  risco_cliente        public.risco_cliente not null default 'medio',
  estado               public.estado_cliente not null default 'activo',
  observacoes          text,
  criado_por           uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em            timestamptz not null default now(),
  actualizado_em       timestamptz not null default now(),
  constraint clientes_id_instituicao_uk unique (id, instituicao_id),
  -- duplicados por BI/NUIT dentro da mesma instituição
  constraint clientes_bi_uk unique (instituicao_id, bi_numero),
  constraint clientes_nuit_uk unique (instituicao_id, nuit)
);

create index clientes_instituicao_nome_idx on public.clientes (instituicao_id, lower(nome));
create index clientes_instituicao_telefone_idx on public.clientes (instituicao_id, telefone);
create index clientes_criado_por_idx on public.clientes (criado_por);

create table public.cliente_documentos (
  id             uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id(),
  cliente_id     uuid not null,
  tipo           public.tipo_documento_cliente not null,
  descricao      text,
  -- caminho no bucket "documentos": <instituicao_id>/clientes/<cliente_id>/<ficheiro>
  ficheiro_path  text not null unique,
  nome_ficheiro  text not null,
  mime_type      text not null,
  tamanho_bytes  integer not null check (tamanho_bytes > 0),
  validade       date,
  verificado_por uuid references auth.users (id) on delete set null,
  verificado_em  timestamptz,
  carregado_por  uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em      timestamptz not null default now(),
  foreign key (cliente_id, instituicao_id)
    references public.clientes (id, instituicao_id) on delete cascade,
  constraint cliente_documentos_caminho_ck
    check (ficheiro_path like instituicao_id::text || '/clientes/' || cliente_id::text || '/%'),
  constraint cliente_documentos_verificacao_ck
    check ((verificado_por is null) = (verificado_em is null))
);

create index cliente_documentos_cliente_idx on public.cliente_documentos (cliente_id, tipo);
create index cliente_documentos_instituicao_idx on public.cliente_documentos (instituicao_id);

create table public.cliente_referencias (
  id             uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id(),
  cliente_id     uuid not null,
  nome           text not null check (length(btrim(nome)) between 3 and 200),
  telefone       text not null check (telefone ~ '^\+258 ?8[2-7]\d{7}$'),
  relacao        text not null check (length(btrim(relacao)) between 2 and 60),
  morada         text,
  criado_em      timestamptz not null default now(),
  foreign key (cliente_id, instituicao_id)
    references public.clientes (id, instituicao_id) on delete cascade
);

create index cliente_referencias_cliente_idx on public.cliente_referencias (cliente_id);
create index cliente_referencias_instituicao_idx on public.cliente_referencias (instituicao_id);

-- -----------------------------------------------------------------------------
-- Grupos solidários
-- -----------------------------------------------------------------------------

create table public.grupos (
  id                         uuid primary key default gen_random_uuid(),
  instituicao_id             uuid not null default private.auth_instituicao_id()
                               references public.instituicoes (id) on delete restrict,
  nome                       text not null check (length(btrim(nome)) between 3 and 200),
  data_constituicao          date,
  local_reuniao              text,
  periodicidade_reuniao      text,
  -- atraso de um membro afecta todo o grupo (configurável por grupo)
  responsabilidade_solidaria boolean not null default true,
  estado                     public.estado_grupo not null default 'em_formacao',
  observacoes                text,
  criado_por                 uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em                  timestamptz not null default now(),
  actualizado_em             timestamptz not null default now(),
  constraint grupos_id_instituicao_uk unique (id, instituicao_id),
  constraint grupos_nome_uk unique (instituicao_id, nome)
);

create index grupos_criado_por_idx on public.grupos (criado_por);

create table public.grupo_membros (
  grupo_id       uuid not null,
  cliente_id     uuid not null,
  instituicao_id uuid not null default private.auth_instituicao_id(),
  papel          public.papel_membro_grupo not null default 'membro',
  entrou_em      timestamptz not null default now(),
  primary key (grupo_id, cliente_id),
  foreign key (grupo_id, instituicao_id)
    references public.grupos (id, instituicao_id) on delete cascade,
  foreign key (cliente_id, instituicao_id)
    references public.clientes (id, instituicao_id) on delete restrict
);

-- um único representante por grupo
create unique index grupo_membros_representante_uk on public.grupo_membros (grupo_id) where papel = 'representante';
create index grupo_membros_cliente_idx on public.grupo_membros (cliente_id);
create index grupo_membros_instituicao_idx on public.grupo_membros (instituicao_id);

create table public.grupo_documentos (
  id             uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null default private.auth_instituicao_id(),
  grupo_id       uuid not null,
  tipo           public.tipo_documento_grupo not null,
  descricao      text,
  ficheiro_path  text not null unique,
  nome_ficheiro  text not null,
  mime_type      text not null,
  tamanho_bytes  integer not null check (tamanho_bytes > 0),
  data_documento date,
  verificado_por uuid references auth.users (id) on delete set null,
  verificado_em  timestamptz,
  carregado_por  uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em      timestamptz not null default now(),
  foreign key (grupo_id, instituicao_id)
    references public.grupos (id, instituicao_id) on delete cascade,
  constraint grupo_documentos_caminho_ck
    check (ficheiro_path like instituicao_id::text || '/grupos/' || grupo_id::text || '/%'),
  constraint grupo_documentos_verificacao_ck
    check ((verificado_por is null) = (verificado_em is null))
);

create index grupo_documentos_grupo_idx on public.grupo_documentos (grupo_id, tipo);
create index grupo_documentos_instituicao_idx on public.grupo_documentos (instituicao_id);

-- -----------------------------------------------------------------------------
-- Triggers: actualizado_em, verificação e auditoria
-- -----------------------------------------------------------------------------

create trigger clientes_actualizado_em before update on public.clientes
  for each row execute function private.definir_actualizado_em();
create trigger grupos_actualizado_em before update on public.grupos
  for each row execute function private.definir_actualizado_em();

-- Quem verifica é sempre o utilizador autenticado (não pode ser forjado pelo cliente)
create or replace function private.carimbar_verificacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.verificado_em is not null and (tg_op = 'INSERT' or old.verificado_em is null) then
    new.verificado_por := auth.uid();
    new.verificado_em := now();
  elsif new.verificado_em is null then
    new.verificado_por := null;
  else
    -- já verificado: mantém o carimbo original
    new.verificado_por := old.verificado_por;
    new.verificado_em := old.verificado_em;
  end if;
  return new;
end;
$$;

create trigger cliente_documentos_verificacao before insert or update on public.cliente_documentos
  for each row execute function private.carimbar_verificacao();
create trigger grupo_documentos_verificacao before insert or update on public.grupo_documentos
  for each row execute function private.carimbar_verificacao();

create trigger clientes_auditoria after insert or update or delete on public.clientes
  for each row execute function private.registar_auditoria();
create trigger cliente_documentos_auditoria after insert or update or delete on public.cliente_documentos
  for each row execute function private.registar_auditoria();
create trigger cliente_referencias_auditoria after insert or update or delete on public.cliente_referencias
  for each row execute function private.registar_auditoria();
create trigger grupos_auditoria after insert or update or delete on public.grupos
  for each row execute function private.registar_auditoria();
create trigger grupo_membros_auditoria after insert or update or delete on public.grupo_membros
  for each row execute function private.registar_auditoria();
create trigger grupo_documentos_auditoria after insert or update or delete on public.grupo_documentos
  for each row execute function private.registar_auditoria();

-- -----------------------------------------------------------------------------
-- Funções auxiliares de acesso
-- -----------------------------------------------------------------------------

-- Leitura de dados de negócio: própria instituição + permissão + dispositivo válido
create or replace function private.pode_ler(p_instituicao_id uuid, p_permissao text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_instituicao_id = private.auth_instituicao_id()
     and private.tem_permissao(p_permissao)
     and private.dispositivo_valido();
$$;

-- Escrita: o mesmo + licença (trial ou paga) activa
create or replace function private.pode_escrever(p_instituicao_id uuid, p_permissao text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_instituicao_id = private.auth_instituicao_id()
     and private.tem_permissao(p_permissao)
     and private.dispositivo_valido()
     and private.licenca_activa();
$$;

revoke all on function private.pode_ler(uuid, text), private.pode_escrever(uuid, text), private.carimbar_verificacao() from public;
grant execute on function private.pode_ler(uuid, text), private.pode_escrever(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------

revoke all on
  public.clientes, public.cliente_documentos, public.cliente_referencias,
  public.grupos, public.grupo_membros, public.grupo_documentos
from anon, authenticated;

grant select on
  public.clientes, public.cliente_documentos, public.cliente_referencias,
  public.grupos, public.grupo_membros, public.grupo_documentos
to authenticated;

-- Clientes não se apagam (histórico de crédito): desactivam-se pelo estado
grant insert (id, nome, genero, data_nascimento, estado_civil, bi_numero, bi_validade, nuit, telefone,
              telefone_alternativo, email, provincia, distrito, bairro, morada, actividade, local_trabalho,
              rendimento_declarado, risco_cliente, estado, observacoes)
  on public.clientes to authenticated;
grant update (nome, genero, data_nascimento, estado_civil, bi_numero, bi_validade, nuit, telefone,
              telefone_alternativo, email, provincia, distrito, bairro, morada, actividade, local_trabalho,
              rendimento_declarado, risco_cliente, estado, observacoes)
  on public.clientes to authenticated;

grant insert (id, cliente_id, tipo, descricao, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes, validade)
  on public.cliente_documentos to authenticated;
grant update (descricao, validade, verificado_em) on public.cliente_documentos to authenticated;
grant delete on public.cliente_documentos to authenticated;

grant insert (id, cliente_id, nome, telefone, relacao, morada) on public.cliente_referencias to authenticated;
grant update (nome, telefone, relacao, morada) on public.cliente_referencias to authenticated;
grant delete on public.cliente_referencias to authenticated;

grant insert (id, nome, data_constituicao, local_reuniao, periodicidade_reuniao, responsabilidade_solidaria, estado, observacoes)
  on public.grupos to authenticated;
grant update (nome, data_constituicao, local_reuniao, periodicidade_reuniao, responsabilidade_solidaria, estado, observacoes)
  on public.grupos to authenticated;

grant insert (grupo_id, cliente_id, papel) on public.grupo_membros to authenticated;
grant update (papel) on public.grupo_membros to authenticated;
grant delete on public.grupo_membros to authenticated;

grant insert (id, grupo_id, tipo, descricao, ficheiro_path, nome_ficheiro, mime_type, tamanho_bytes, data_documento)
  on public.grupo_documentos to authenticated;
grant update (descricao, data_documento, verificado_em) on public.grupo_documentos to authenticated;
grant delete on public.grupo_documentos to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.clientes            enable row level security;
alter table public.cliente_documentos  enable row level security;
alter table public.cliente_referencias enable row level security;
alter table public.grupos              enable row level security;
alter table public.grupo_membros       enable row level security;
alter table public.grupo_documentos    enable row level security;

-- clientes
create policy "clientes: ler" on public.clientes for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'clientes.ler')));
create policy "clientes: criar" on public.clientes for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'clientes.criar')));
create policy "clientes: editar" on public.clientes for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'clientes.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'clientes.editar')));

-- cliente_documentos
create policy "cliente_documentos: ler" on public.cliente_documentos for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'documentos.ler')));
create policy "cliente_documentos: criar" on public.cliente_documentos for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'documentos.criar')));
create policy "cliente_documentos: editar" on public.cliente_documentos for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'documentos.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'documentos.editar')));
-- só documentos ainda não verificados podem ser apagados (substituição de ficheiro errado)
create policy "cliente_documentos: apagar" on public.cliente_documentos for delete to authenticated
  using ((select private.pode_escrever(instituicao_id, 'documentos.editar')) and verificado_em is null);

-- cliente_referencias (fazem parte da ficha do cliente)
create policy "cliente_referencias: ler" on public.cliente_referencias for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'clientes.ler')));
create policy "cliente_referencias: criar" on public.cliente_referencias for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'clientes.editar'))
           or (select private.pode_escrever(instituicao_id, 'clientes.criar')));
create policy "cliente_referencias: editar" on public.cliente_referencias for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'clientes.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'clientes.editar')));
create policy "cliente_referencias: apagar" on public.cliente_referencias for delete to authenticated
  using ((select private.pode_escrever(instituicao_id, 'clientes.editar')));

-- grupos (mesmas permissões dos clientes)
create policy "grupos: ler" on public.grupos for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'clientes.ler')));
create policy "grupos: criar" on public.grupos for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'clientes.criar')));
create policy "grupos: editar" on public.grupos for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'clientes.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'clientes.editar')));

create policy "grupo_membros: ler" on public.grupo_membros for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'clientes.ler')));
create policy "grupo_membros: criar" on public.grupo_membros for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'clientes.editar'))
           or (select private.pode_escrever(instituicao_id, 'clientes.criar')));
create policy "grupo_membros: editar" on public.grupo_membros for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'clientes.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'clientes.editar')));
create policy "grupo_membros: apagar" on public.grupo_membros for delete to authenticated
  using ((select private.pode_escrever(instituicao_id, 'clientes.editar')));

create policy "grupo_documentos: ler" on public.grupo_documentos for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'documentos.ler')));
create policy "grupo_documentos: criar" on public.grupo_documentos for insert to authenticated
  with check ((select private.pode_escrever(instituicao_id, 'documentos.criar')));
create policy "grupo_documentos: editar" on public.grupo_documentos for update to authenticated
  using ((select private.pode_escrever(instituicao_id, 'documentos.editar')))
  with check ((select private.pode_escrever(instituicao_id, 'documentos.editar')));
create policy "grupo_documentos: apagar" on public.grupo_documentos for delete to authenticated
  using ((select private.pode_escrever(instituicao_id, 'documentos.editar')) and verificado_em is null);

-- -----------------------------------------------------------------------------
-- Documentos obrigatórios
--
-- configuracoes da instituição:
--   documentos_obrigatorios        text[]  (default: bi, nuit, declaracao_bairro)
--   limite_registo_criminal        numeric (MZN; acima deste valor pede registo criminal)
-- TODO(confirmar): lista legal mínima e limite por defeito (cada instituição define o seu).
-- -----------------------------------------------------------------------------

create or replace function public.documentos_cliente_em_falta(p_cliente_id uuid, p_valor numeric default null)
returns table (tipo public.tipo_documento_cliente, motivo text)
language sql
stable
security invoker
set search_path = ''
as $$
  with cfg as (
    select
      coalesce(
        (select array_agg(x::public.tipo_documento_cliente)
           from jsonb_array_elements_text(i.configuracoes -> 'documentos_obrigatorios') x),
        array['bi', 'nuit', 'declaracao_bairro']::public.tipo_documento_cliente[]
      ) as base,
      nullif(i.configuracoes ->> 'limite_registo_criminal', '')::numeric as limite_rc
    from public.clientes c
    join public.instituicoes i on i.id = c.instituicao_id
    where c.id = p_cliente_id
  ),
  exigidos as (
    select unnest(cfg.base) as tipo, 'Obrigatório para todos os clientes' as motivo from cfg
    union
    select 'registo_criminal'::public.tipo_documento_cliente,
           'Exigido para valores acima de ' || to_char(cfg.limite_rc, 'FM999G999G999G990D00') || ' MT'
    from cfg
    where cfg.limite_rc is not null and p_valor is not null and p_valor > cfg.limite_rc
  )
  select e.tipo, e.motivo
  from exigidos e
  where not exists (
    select 1
    from public.cliente_documentos d
    where d.cliente_id = p_cliente_id
      and d.tipo = e.tipo
      and (d.validade is null or d.validade >= (now() at time zone 'Africa/Maputo')::date)
  )
  order by e.tipo;
$$;

revoke all on function public.documentos_cliente_em_falta(uuid, numeric) from public, anon;
grant execute on function public.documentos_cliente_em_falta(uuid, numeric) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: bucket privado "documentos" (10 MB; PDF e imagens)
-- Caminho: <instituicao_id>/<clientes|grupos>/<id>/<ficheiro>
-- Acesso por URL assinada de curta duração gerada no frontend.
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "documentos: ler da instituição" on storage.objects for select to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (select private.pode_ler(private.auth_instituicao_id(), 'documentos.ler'))
  );

create policy "documentos: carregar na instituição" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (storage.foldername(name))[2] in ('clientes', 'grupos')
    and (select private.pode_escrever(private.auth_instituicao_id(), 'documentos.criar'))
  );

-- apagar só ficheiros cujo registo ainda não foi verificado (ou órfãos de um upload falhado)
create policy "documentos: apagar não verificados" on storage.objects for delete to authenticated
  using (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = (select private.auth_instituicao_id())::text
    and (select private.pode_escrever(private.auth_instituicao_id(), 'documentos.editar'))
    and not exists (select 1 from public.cliente_documentos d where d.ficheiro_path = name and d.verificado_em is not null)
    and not exists (select 1 from public.grupo_documentos d where d.ficheiro_path = name and d.verificado_em is not null)
  );
