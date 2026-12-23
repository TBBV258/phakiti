-- =============================================================================
-- Onboarding dentro da app: o registo cria só a conta; no primeiro login o utilizador
-- preenche os dados obrigatórios da instituição (página /boas-vindas). Contacto
-- (telefone MZ) e morada passam a ser obrigatórios também no servidor.
-- =============================================================================

create or replace function public.concluir_registo_instituicao(
  p_nome_instituicao text,
  p_nuit             text,
  p_nr_registo_bm    text,
  p_contacto         text,
  p_morada           text,
  p_nome_admin       text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id        uuid := (select auth.uid());
  v_instituicao_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Sessão inválida.';
  end if;

  if exists (select 1 from public.perfis p where p.user_id = v_user_id) then
    raise exception using errcode = 'P0001', message = 'Este utilizador já pertence a uma instituição.';
  end if;

  p_nome_instituicao := nullif(btrim(p_nome_instituicao), '');
  p_nuit             := nullif(regexp_replace(coalesce(p_nuit, ''), '\s', '', 'g'), '');
  p_nr_registo_bm    := nullif(btrim(p_nr_registo_bm), '');
  p_nome_admin       := nullif(btrim(p_nome_admin), '');
  p_contacto         := nullif(regexp_replace(coalesce(p_contacto, ''), '[\s\-()]', '', 'g'), '');
  p_morada           := nullif(btrim(p_morada), '');

  if p_nome_instituicao is null or length(p_nome_instituicao) > 200 then
    raise exception using errcode = 'P0001', message = 'Nome da instituição inválido.';
  end if;
  if p_nome_admin is null or length(p_nome_admin) > 120 then
    raise exception using errcode = 'P0001', message = 'Nome do administrador inválido.';
  end if;
  if p_nuit is null or p_nuit !~ '^\d{9}$' then
    raise exception using errcode = 'P0001', message = 'NUIT inválido (9 dígitos).';
  end if;
  if p_nr_registo_bm is null or length(p_nr_registo_bm) > 60 then
    raise exception using errcode = 'P0001', message = 'Número de registo no Banco de Moçambique obrigatório.';
  end if;
  -- Telefone moçambicano (móvel 82–87 ou fixo 2x), com ou sem +258
  if p_contacto is null or p_contacto !~ '^(\+?258)?(8[2-7]\d{7}|2\d{7})$' then
    raise exception using errcode = 'P0001', message = 'Contacto telefónico inválido.';
  end if;
  if p_morada is null or length(p_morada) < 5 or length(p_morada) > 300 then
    raise exception using errcode = 'P0001', message = 'Indique a morada da instituição.';
  end if;
  if exists (select 1 from public.instituicoes i where i.nuit = p_nuit) then
    raise exception using errcode = 'P0001', message = 'Já existe uma instituição registada com este NUIT.';
  end if;

  insert into public.instituicoes (nome, nuit, nr_registo_bm, contacto, morada, configuracoes)
  values (
    p_nome_instituicao, p_nuit, p_nr_registo_bm, p_contacto, p_morada,
    jsonb_build_object('aprovacao_dispositivos', false)
  )
  returning id into v_instituicao_id;

  insert into public.perfis (user_id, instituicao_id, nome, papel)
  values (v_user_id, v_instituicao_id, p_nome_admin, 'admin');

  return v_instituicao_id;
end;
$$;

revoke all on function public.concluir_registo_instituicao(text, text, text, text, text, text) from public, anon;
grant execute on function public.concluir_registo_instituicao(text, text, text, text, text, text) to authenticated;
