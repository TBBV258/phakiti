-- =============================================================================
-- Fase 6: livro de reclamações electrónico
--
-- Aviso n.º 9/GBM/2020 (tratamento de reclamações): identificação do reclamante,
-- conteúdo, data/hora e confirmação; resposta por escrito em 30 dias, prorrogável
-- uma vez por 10 dias com justificação; arquivo mínimo de 5 anos; relatório
-- mensal ao Banco de Moçambique até ao dia 15.
-- TODO(confirmar): aplicação exacta do Aviso 9/2020 a operadores de microcrédito;
-- se os prazos são em dias de calendário (assumido) ou úteis; formato do relatório
-- mensal pedido pelo BM.
--
-- Sem apagar: não há política nem permissão de DELETE (arquivo de 5 anos). As
-- alterações passam só pelas funções abaixo e ficam na auditoria.
-- =============================================================================

create type public.estado_reclamacao as enum ('registada', 'prorrogada', 'respondida');
create type public.canal_reclamacao as enum (
  'presencial', 'telefone', 'email', 'whatsapp', 'carta', 'livro_fisico', 'outro'
);
create type public.categoria_reclamacao as enum (
  'atendimento', 'juros_encargos', 'cobranca', 'pagamentos', 'contrato',
  'dados_pessoais', 'garantias', 'outro'
);

create table private.sequencias_reclamacao (
  instituicao_id uuid not null references public.instituicoes (id) on delete restrict,
  ano            integer not null,
  ultimo_numero  bigint not null default 0 check (ultimo_numero >= 0),
  primary key (instituicao_id, ano)
);
alter table private.sequencias_reclamacao enable row level security;
revoke all on table private.sequencias_reclamacao from public, anon, authenticated;

create table public.reclamacoes (
  id                        uuid primary key default gen_random_uuid(),
  instituicao_id            uuid not null default private.auth_instituicao_id()
                              references public.instituicoes (id),
  numero                    text not null,
  -- reclamante
  reclamante_nome           text not null check (length(trim(reclamante_nome)) >= 3),
  reclamante_identificacao  text not null check (length(trim(reclamante_identificacao)) >= 3),
  reclamante_nacionalidade  text not null default 'Moçambicana',
  reclamante_endereco       text not null,
  reclamante_contacto       text not null,
  cliente_id                uuid,
  emprestimo_id             uuid,
  -- reclamação
  canal                     public.canal_reclamacao not null,
  categoria                 public.categoria_reclamacao not null default 'outro',
  conteudo                  text not null check (length(trim(conteudo)) >= 10),
  recebida_em               timestamptz not null default now(),
  confirmada_pelo_reclamante boolean not null default false,
  -- prazos
  estado                    public.estado_reclamacao not null default 'registada',
  prazo_resposta            date not null,
  prorrogada_em             timestamptz,
  motivo_prorrogacao        text,
  -- resposta
  resposta                  text,
  procedente                boolean,
  causa                     text,
  medidas                   text,
  respondida_em             timestamptz,
  respondida_por            uuid references auth.users (id) on delete set null,
  registada_por             uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em                 timestamptz not null default now(),
  actualizado_em            timestamptz not null default now(),
  constraint reclamacoes_id_instituicao_uk unique (id, instituicao_id),
  constraint reclamacoes_numero_uk unique (instituicao_id, numero),
  constraint reclamacoes_cliente_fk foreign key (cliente_id, instituicao_id)
    references public.clientes (id, instituicao_id) on delete restrict,
  constraint reclamacoes_emprestimo_fk foreign key (emprestimo_id, instituicao_id)
    references public.emprestimos (id, instituicao_id) on delete restrict,
  constraint reclamacoes_prorrogacao_ck check (
    (estado = 'prorrogada') <= (prorrogada_em is not null and length(trim(coalesce(motivo_prorrogacao, ''))) >= 10)
  ),
  constraint reclamacoes_resposta_ck check (
    estado <> 'respondida'
    or (respondida_em is not null and length(trim(coalesce(resposta, ''))) >= 10 and procedente is not null)
  )
);
create index reclamacoes_instituicao_estado_idx on public.reclamacoes (instituicao_id, estado, prazo_resposta);
create index reclamacoes_instituicao_recebida_idx on public.reclamacoes (instituicao_id, recebida_em desc);

create trigger reclamacoes_auditoria after insert or update or delete on public.reclamacoes
  for each row execute function private.registar_auditoria();

revoke all on public.reclamacoes from anon, authenticated;
grant select on public.reclamacoes to authenticated;
alter table public.reclamacoes enable row level security;
create policy "reclamacoes: ler" on public.reclamacoes for select to authenticated
  using ((select private.pode_ler(instituicao_id, 'reclamacoes.ler')));

-- -----------------------------------------------------------------------------
-- Registar
-- -----------------------------------------------------------------------------
create or replace function public.registar_reclamacao(
  p_id uuid,
  p_reclamante_nome text,
  p_reclamante_identificacao text,
  p_reclamante_nacionalidade text,
  p_reclamante_endereco text,
  p_reclamante_contacto text,
  p_canal public.canal_reclamacao,
  p_categoria public.categoria_reclamacao,
  p_conteudo text,
  p_recebida_em timestamptz,
  p_confirmada boolean,
  p_cliente_id uuid default null,
  p_emprestimo_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_recebida timestamptz := coalesce(p_recebida_em, now());
  v_ano integer;
  v_seq bigint;
begin
  if auth.uid() is null or not private.pode_escrever(v_inst, 'reclamacoes.criar') then
    raise exception 'Sem permissão para registar reclamações.';
  end if;
  if v_recebida > now() + interval '5 minutes' then
    raise exception 'A data de recepção não pode ser no futuro.';
  end if;
  if length(trim(coalesce(p_reclamante_nome, ''))) < 3 then raise exception 'Indique o nome do reclamante.'; end if;
  if length(trim(coalesce(p_reclamante_identificacao, ''))) < 3 then raise exception 'Indique o documento de identificação do reclamante.'; end if;
  if length(trim(coalesce(p_reclamante_endereco, ''))) < 3 then raise exception 'Indique o endereço do reclamante.'; end if;
  if length(trim(coalesce(p_reclamante_contacto, ''))) < 6 then raise exception 'Indique um contacto do reclamante.'; end if;
  if length(trim(coalesce(p_conteudo, ''))) < 10 then raise exception 'Descreva a reclamação (pelo menos 10 caracteres).'; end if;
  if p_emprestimo_id is not null and p_cliente_id is null then
    select cliente_id into p_cliente_id from public.emprestimos where id = p_emprestimo_id and instituicao_id = v_inst;
  end if;

  v_ano := extract(year from v_recebida at time zone 'Africa/Maputo')::integer;
  insert into private.sequencias_reclamacao (instituicao_id, ano, ultimo_numero)
    values (v_inst, v_ano, 1)
  on conflict (instituicao_id, ano) do update
    set ultimo_numero = private.sequencias_reclamacao.ultimo_numero + 1
  returning ultimo_numero into v_seq;

  insert into public.reclamacoes (
    id, instituicao_id, numero, reclamante_nome, reclamante_identificacao, reclamante_nacionalidade,
    reclamante_endereco, reclamante_contacto, cliente_id, emprestimo_id, canal, categoria, conteudo,
    recebida_em, confirmada_pelo_reclamante, prazo_resposta
  ) values (
    coalesce(p_id, gen_random_uuid()), v_inst, 'REC-' || v_ano || '-' || lpad(v_seq::text, 5, '0'),
    trim(p_reclamante_nome), trim(p_reclamante_identificacao),
    coalesce(nullif(trim(p_reclamante_nacionalidade), ''), 'Moçambicana'),
    trim(p_reclamante_endereco), trim(p_reclamante_contacto), p_cliente_id, p_emprestimo_id,
    p_canal, coalesce(p_categoria, 'outro'), trim(p_conteudo),
    v_recebida, coalesce(p_confirmada, false),
    (v_recebida at time zone 'Africa/Maputo')::date + 30
  )
  returning id into p_id;
  return p_id;
end;
$$;
revoke all on function public.registar_reclamacao(uuid, text, text, text, text, text, public.canal_reclamacao,
  public.categoria_reclamacao, text, timestamptz, boolean, uuid, uuid) from public, anon;
grant execute on function public.registar_reclamacao(uuid, text, text, text, text, text, public.canal_reclamacao,
  public.categoria_reclamacao, text, timestamptz, boolean, uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Prorrogar (uma vez, +10 dias, com justificação, antes de o prazo acabar)
-- -----------------------------------------------------------------------------
create or replace function public.prorrogar_reclamacao(p_reclamacao_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reclamacoes%rowtype;
begin
  select * into v_r from public.reclamacoes where id = p_reclamacao_id for update;
  if v_r.id is null or auth.uid() is null or not private.pode_escrever(v_r.instituicao_id, 'reclamacoes.editar') then
    raise exception 'Reclamação não encontrada ou sem permissão.';
  end if;
  if v_r.estado = 'respondida' then raise exception 'A reclamação já foi respondida.'; end if;
  if v_r.estado = 'prorrogada' then raise exception 'O prazo só pode ser prorrogado uma vez.'; end if;
  if current_date > v_r.prazo_resposta then
    raise exception 'O prazo de 30 dias já terminou: a prorrogação tem de ser pedida antes.';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'Justifique a prorrogação (pelo menos 10 caracteres).';
  end if;
  update public.reclamacoes
    set estado = 'prorrogada', prorrogada_em = now(), motivo_prorrogacao = trim(p_motivo),
        prazo_resposta = prazo_resposta + 10, actualizado_em = now()
    where id = v_r.id;
end;
$$;
revoke all on function public.prorrogar_reclamacao(uuid, text) from public, anon;
grant execute on function public.prorrogar_reclamacao(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Responder (por escrito; fica fechada)
-- -----------------------------------------------------------------------------
create or replace function public.responder_reclamacao(
  p_reclamacao_id uuid,
  p_resposta text,
  p_procedente boolean,
  p_causa text,
  p_medidas text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reclamacoes%rowtype;
begin
  select * into v_r from public.reclamacoes where id = p_reclamacao_id for update;
  if v_r.id is null or auth.uid() is null or not private.pode_escrever(v_r.instituicao_id, 'reclamacoes.editar') then
    raise exception 'Reclamação não encontrada ou sem permissão.';
  end if;
  if v_r.estado = 'respondida' then raise exception 'A reclamação já foi respondida.'; end if;
  if length(trim(coalesce(p_resposta, ''))) < 10 then raise exception 'Escreva a resposta ao reclamante.'; end if;
  if p_procedente is null then raise exception 'Indique se a reclamação é procedente.'; end if;
  update public.reclamacoes
    set estado = 'respondida', resposta = trim(p_resposta), procedente = p_procedente,
        causa = nullif(trim(coalesce(p_causa, '')), ''), medidas = nullif(trim(coalesce(p_medidas, '')), ''),
        respondida_em = now(), respondida_por = auth.uid(), actualizado_em = now()
    where id = v_r.id;
end;
$$;
revoke all on function public.responder_reclamacao(uuid, text, boolean, text, text) from public, anon;
grant execute on function public.responder_reclamacao(uuid, text, boolean, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Relatório mensal (resumo e causas) — para enviar ao BM até ao dia 15
-- -----------------------------------------------------------------------------
create or replace function public.relatorio_reclamacoes_mensal(p_ano integer, p_mes integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inst uuid := private.auth_instituicao_id();
  v_ini date;
  v_fim date;
  v_res jsonb;
begin
  if v_inst is null or not (private.pode_ler(v_inst, 'relatorios.reclamacoes') or private.pode_ler(v_inst, 'reclamacoes.ler')) then
    raise exception 'Sem permissão para o relatório de reclamações.';
  end if;
  if p_mes not between 1 and 12 or p_ano not between 2000 and 2100 then
    raise exception 'Mês inválido.';
  end if;
  v_ini := make_date(p_ano, p_mes, 1);
  v_fim := (v_ini + interval '1 month')::date;

  with base as (
    select r.*, (r.recebida_em at time zone 'Africa/Maputo')::date as dia
    from public.reclamacoes r where r.instituicao_id = v_inst
  ),
  mes as (select * from base where dia >= v_ini and dia < v_fim),
  respondidas as (
    select * from base
    where respondida_em is not null
      and (respondida_em at time zone 'Africa/Maputo')::date >= v_ini
      and (respondida_em at time zone 'Africa/Maputo')::date < v_fim
  )
  select jsonb_build_object(
    'periodo', to_char(v_ini, 'YYYY-MM'),
    'pendentes_inicio', (select count(*) from base where dia < v_ini
                          and (respondida_em is null or (respondida_em at time zone 'Africa/Maputo')::date >= v_ini)),
    'recebidas', (select count(*) from mes),
    'respondidas', (select count(*) from respondidas),
    'respondidas_no_prazo', (select count(*) from respondidas where (respondida_em at time zone 'Africa/Maputo')::date <= prazo_resposta),
    'respondidas_fora_prazo', (select count(*) from respondidas where (respondida_em at time zone 'Africa/Maputo')::date > prazo_resposta),
    'procedentes', (select count(*) from respondidas where procedente),
    'improcedentes', (select count(*) from respondidas where not procedente),
    'prorrogadas', (select count(*) from base where prorrogada_em is not null
                     and (prorrogada_em at time zone 'Africa/Maputo')::date >= v_ini
                     and (prorrogada_em at time zone 'Africa/Maputo')::date < v_fim),
    'pendentes_fim', (select count(*) from base where dia < v_fim
                       and (respondida_em is null or (respondida_em at time zone 'Africa/Maputo')::date >= v_fim)),
    'pendentes_fora_prazo', (select count(*) from base where dia < v_fim and prazo_resposta < least(v_fim - 1, current_date)
                              and (respondida_em is null or (respondida_em at time zone 'Africa/Maputo')::date >= v_fim)),
    'tempo_medio_dias', (select round(avg(extract(epoch from respondida_em - recebida_em) / 86400)::numeric, 1) from respondidas),
    'por_categoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', categoria, 'quantidade', n) order by n desc)
                               from (select categoria, count(*) n from mes group by categoria) x), '[]'::jsonb),
    'por_canal', coalesce((select jsonb_agg(jsonb_build_object('canal', canal, 'quantidade', n) order by n desc)
                           from (select canal, count(*) n from mes group by canal) x), '[]'::jsonb),
    'causas', coalesce((select jsonb_agg(jsonb_build_object('numero', numero, 'categoria', categoria, 'procedente', procedente,
                                                            'causa', causa, 'medidas', medidas) order by numero)
                        from respondidas), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.relatorio_reclamacoes_mensal(integer, integer) from public, anon;
grant execute on function public.relatorio_reclamacoes_mensal(integer, integer) to authenticated;
