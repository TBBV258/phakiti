-- =============================================================================
-- Correcções da auditoria de 23/12/2026
--  1. Taxa por período: a taxa mensal do produto passa a ser convertida para o
--     período da prestação (semanal ÷ 52 × 12, quinzenal ÷ 26 × 12). A TAEG
--     aproximada usa a duração real em meses.
--  2. Desembolso exige documentos obrigatórios VERIFICADOS.
--  3. Detecção de pagamentos duplicados (referência, comprovativo, mesmo valor e data).
--  4. Dispositivos: uma só política de alteração; um utilizador só pode revogar o
--     próprio dispositivo (antes conseguia activar um dispositivo pendente).
--  5. Auditoria: registos feitos pela Edge Function (chave de serviço) ficam com
--     o utilizador dono do dispositivo.
-- =============================================================================

-- 1. ---------------------------------------------------------------------------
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
  -- períodos por ano: semanal 52, quinzenal 26; mensal e prestação única = 12
  v_periodos numeric := case p_periodicidade when 'semanal' then 52 when 'quinzenal' then 26 else 12 end;
  -- TODO(confirmar): conversão proporcional (e não composta) da taxa mensal
  v_i numeric := round(p_taxa_mensal * 12 / v_periodos, 10);
  v_prestacao numeric;
  v_saldo numeric := p_capital;
  v_capital numeric;
  v_juros numeric;
  v_total numeric;
  v_total_juros numeric := 0;
  v_itens jsonb := '[]'::jsonb;
  v_dias integer;
  v_juros_total numeric;
  v_juros_acum numeric := 0;
  v_base date;
begin
  if p_capital <= 0 or p_prazo <= 0 or p_taxa_mensal < 0 then
    raise exception 'Parâmetros inválidos';
  end if;
  v_dias := case p_periodicidade when 'semanal' then 7 when 'quinzenal' then 14 when 'mensal' then 30 else 0 end;
  v_juros_total := round(p_capital * v_i * p_prazo, 2);
  -- 1.º vencimento: data indicada ou um período a contar de hoje
  v_base := coalesce(p_primeiro_vencimento - v_dias, current_date);

  if p_metodo = 'price' and v_i > 0 then
    v_prestacao := round(p_capital * v_i / nullif(1 - power(1 + v_i, -p_prazo), 0), 2);
  else
    v_prestacao := round(p_capital / p_prazo, 2);
  end if;

  for k in 1..p_prazo loop
    if p_metodo = 'flat' or (p_metodo = 'price' and v_i = 0) then
      v_capital := case when k = p_prazo then v_saldo else round(p_capital / p_prazo, 2) end;
      -- igual ao calcularFlat: a última prestação absorve o arredondamento
      v_juros := case when k = p_prazo then v_juros_total - v_juros_acum else round(v_juros_total / p_prazo, 2) end;
      v_juros_acum := v_juros_acum + v_juros;
    elsif p_metodo = 'saldo_devedor' then
      v_capital := case when k = p_prazo then v_saldo else round(p_capital / p_prazo, 2) end;
      v_juros := round(v_saldo * v_i, 2);
    else
      v_juros := round(v_saldo * v_i, 2);
      v_capital := case when k = p_prazo then v_saldo else round(v_prestacao - v_juros, 2) end;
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
    'tan', p_taxa_mensal * 12,
    'taxa_periodo', v_i,
    -- duração real em meses: 13 prestações semanais ≈ 3 meses
    'taeg_aproximada', round(v_total_juros / p_capital / (p_prazo * 12 / v_periodos) * 12 * 100, 2)
  );
end;
$$;

-- 2. ---------------------------------------------------------------------------
-- Os documentos carregados mas por verificar também contam como "em falta"
-- (com motivo próprio), o que bloqueia o desembolso.
-- TODO(confirmar): exigir verificação de todos os documentos obrigatórios.
create or replace function public.documentos_cliente_em_falta(p_cliente_id uuid, p_valor numeric default null)
returns table (tipo public.tipo_documento_cliente, motivo text)
language sql
stable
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
  ),
  validos as (
    select d.tipo, bool_or(d.verificado_em is not null) as verificado
    from public.cliente_documentos d
    where d.cliente_id = p_cliente_id
      and (d.validade is null or d.validade >= (now() at time zone 'Africa/Maputo')::date)
    group by d.tipo
  )
  select e.tipo,
         case when v.tipo is null then e.motivo else 'Carregado, mas ainda não verificado' end
  from exigidos e
  left join validos v on v.tipo = e.tipo
  where v.tipo is null or not v.verificado
  order by e.tipo;
$$;

-- 3. ---------------------------------------------------------------------------
drop function if exists public.registar_pagamento(uuid, numeric, date, text, text, text, text);

create or replace function public.registar_pagamento(
  p_emprestimo_id uuid,
  p_valor numeric,
  p_data_pagamento date,
  p_comprovativo_path text,
  p_nome_ficheiro text default null,
  p_referencia_externa text default null,
  p_chave_idempotencia text default null,
  p_confirmar_duplicado boolean default false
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
  v_ref text := nullif(btrim(coalesce(p_referencia_externa, '')), '');
  v_outro record;
begin
  v_inst := private.auth_instituicao_id();
  if auth.uid() is null or not private.pode_escrever(v_inst, 'pagamentos.criar') then
    if auth.uid() is not null and v_inst is not null and private.tem_permissao('pagamentos.criar') and not private.licenca_activa() then
      raise exception 'A licença expirou: não é possível registar pagamentos até a renovar.';
    end if;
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
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documentos' and o.name = p_comprovativo_path) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.';
  end if;
  if p_chave_idempotencia is not null
     and (length(p_chave_idempotencia) > 128 or length(btrim(p_chave_idempotencia)) = 0) then
    raise exception 'Chave de idempotência inválida.';
  end if;
  if not exists (
    select 1 from public.emprestimos e
    where e.id = p_emprestimo_id and e.instituicao_id = v_inst and e.estado in ('desembolsado', 'activo')
  ) then
    raise exception 'Empréstimo não elegível para pagamento.';
  end if;

  -- Reenvio da mesma operação (ex.: fila offline): devolve o pagamento já registado
  if p_chave_idempotencia is not null then
    select * into v_pagamento from public.pagamentos
    where instituicao_id = v_inst and chave_idempotencia = p_chave_idempotencia;
    if v_pagamento.id is not null then
      if v_pagamento.emprestimo_id is distinct from p_emprestimo_id
         or v_pagamento.valor is distinct from p_valor
         or v_pagamento.data_pagamento is distinct from p_data_pagamento
         or v_pagamento.referencia_externa is distinct from p_referencia_externa then
        raise exception 'A chave de idempotência já foi usada para outro pagamento.';
      end if;
      return v_pagamento.id;
    end if;
  end if;

  -- Duplicados certos: o mesmo comprovativo ou a mesma referência da transacção
  if exists (select 1 from public.pagamentos where instituicao_id = v_inst and comprovativo_path = p_comprovativo_path) then
    raise exception 'Este comprovativo já foi usado noutro pagamento.';
  end if;
  if v_ref is not null then
    select p.data_pagamento, p.valor into v_outro
    from public.pagamentos p
    where p.instituicao_id = v_inst and p.tipo = 'normal' and p.estado <> 'estornado'
      and lower(btrim(p.referencia_externa)) = lower(v_ref)
    limit 1;
    if found then
      raise exception 'Já existe um pagamento com a referência % (% MT em %). Verifique se não é o mesmo pagamento.',
        v_ref, to_char(v_outro.valor, 'FM999G999G990D00'), to_char(v_outro.data_pagamento, 'DD/MM/YYYY');
    end if;
  end if;
  -- Duplicado provável: mesmo empréstimo, valor e data. Pede confirmação explícita.
  if not p_confirmar_duplicado and exists (
    select 1 from public.pagamentos p
    where p.instituicao_id = v_inst and p.emprestimo_id = p_emprestimo_id and p.tipo = 'normal'
      and p.estado <> 'estornado' and p.valor = p_valor and p.data_pagamento = p_data_pagamento
  ) then
    raise exception using
      errcode = 'PH001',
      message = 'Possível pagamento duplicado: já existe um pagamento de '
        || to_char(p_valor, 'FM999G999G990D00') || ' MT em ' || to_char(p_data_pagamento, 'DD/MM/YYYY')
        || ' para este empréstimo.';
  end if;

  insert into public.pagamentos (
    instituicao_id, emprestimo_id, tipo, estado, valor, data_pagamento,
    referencia_externa, comprovativo_path, nome_ficheiro, chave_idempotencia
  ) values (
    v_inst, p_emprestimo_id, 'normal', 'pendente', p_valor, p_data_pagamento,
    p_referencia_externa, p_comprovativo_path, p_nome_ficheiro, p_chave_idempotencia
  )
  on conflict (instituicao_id, chave_idempotencia) where chave_idempotencia is not null do nothing
  returning id into v_id;

  if v_id is null then
    -- corrida entre dois pedidos com a mesma chave
    select id into v_id from public.pagamentos where instituicao_id = v_inst and chave_idempotencia = p_chave_idempotencia;
  end if;
  return v_id;
end;
$$;
revoke all on function public.registar_pagamento(uuid, numeric, date, text, text, text, text, boolean) from public, anon;
grant execute on function public.registar_pagamento(uuid, numeric, date, text, text, text, text, boolean) to authenticated;

-- 4. ---------------------------------------------------------------------------
drop policy if exists "dispositivos: admin gere os da instituição" on public.dispositivos;
drop policy if exists "dispositivos: utilizador revoga o próprio" on public.dispositivos;
create policy "dispositivos: alterar" on public.dispositivos for update to authenticated
  using (
    user_id = (select auth.uid())
    or (instituicao_id = (select private.auth_instituicao_id())
        and (select private.tem_permissao('utilizadores.editar'))
        and (select private.dispositivo_valido()))
  )
  with check (
    -- o próprio utilizador só pode revogar; tudo o resto é do administrador
    (user_id = (select auth.uid()) and estado = 'revogado')
    or (instituicao_id = (select private.auth_instituicao_id())
        and (select private.tem_permissao('utilizadores.editar'))
        and (select private.dispositivo_valido()))
  );

-- 5. ---------------------------------------------------------------------------
create or replace function private.registar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes  jsonb;
  v_depois jsonb;
  v_registo jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_antes := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_depois := to_jsonb(new); end if;
  v_registo := coalesce(v_depois, v_antes);

  insert into public.auditoria (instituicao_id, user_id, device_id, tabela, registo_id, accao, antes, depois)
  values (
    case when tg_table_name = 'instituicoes' then (v_registo ->> 'id')::uuid
         else (v_registo ->> 'instituicao_id')::uuid end,
    -- a Edge Function registar_dispositivo usa a chave de serviço (sem auth.uid()):
    -- nesse caso o autor é o dono do dispositivo
    coalesce(auth.uid(),
             case when tg_table_name = 'dispositivos' then (v_registo ->> 'user_id')::uuid end),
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
