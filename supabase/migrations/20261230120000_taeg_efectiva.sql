-- TAEG efectiva. A fórmula anterior (juros ÷ capital ÷ duração × 12) dava valores menores do que
-- a TAN nos planos Price e Saldo devedor (ex.: 5% ao mês em 12 meses → 35,4% em vez de ~79,6%).
-- Agora: taxa por período i que iguala o valor recebido pelo cliente ao valor actual das
-- prestações (TIR), anualizada de forma composta, (1 + i)^(períodos por ano) − 1.
-- Igual a calcularTAEG em src/lib/amortizacao.ts.
-- TODO(confirmar): fórmula e encargos a incluir exigidos pelo Banco de Moçambique.

create or replace function private.taeg_efectiva(
  p_valor_recebido numeric,   -- capital menos encargos pagos à cabeça
  p_prestacoes numeric[],     -- total de cada prestação, por ordem, um período entre elas
  p_periodos_ano integer
)
returns numeric
language plpgsql
immutable
set search_path to ''
as $$
declare
  v_baixo numeric := 0;
  v_alto numeric := 1;
  v_meio numeric;
  v_n integer := 0;

  v_va numeric;  -- valor actual das prestações à taxa do meio
begin
  if p_valor_recebido is null or p_valor_recebido <= 0 or coalesce(array_length(p_prestacoes, 1), 0) = 0 then
    return 0;
  end if;
  -- Sem juros (ou a pagar menos do que recebeu) a taxa efectiva é zero
  if (select sum(t) from unnest(p_prestacoes) t) <= p_valor_recebido then
    return 0;
  end if;
  -- O valor actual desce quando a taxa sobe: alarga o intervalo e depois divide-o ao meio
  while v_alto < 1000 and (
    select sum(t / power(1 + v_alto, k)) from unnest(p_prestacoes) with ordinality as x(t, k)
  ) > p_valor_recebido loop
    v_alto := v_alto * 2;
  end loop;
  while v_n < 200 and v_alto - v_baixo > 1e-14 loop
    v_meio := (v_baixo + v_alto) / 2;
    select sum(t / power(1 + v_meio, k)) into v_va
      from unnest(p_prestacoes) with ordinality as x(t, k);
    if v_va > p_valor_recebido then v_baixo := v_meio; else v_alto := v_meio; end if;
    v_n := v_n + 1;
  end loop;
  return round((power(1 + (v_baixo + v_alto) / 2, p_periodos_ano) - 1) * 100, 2);
end;
$$;

revoke all on function private.taeg_efectiva(numeric, numeric[], integer) from public, anon;
grant execute on function private.taeg_efectiva(numeric, numeric[], integer) to authenticated, service_role;

create or replace function public.simular_emprestimo(p_capital numeric, p_taxa_mensal numeric, p_prazo integer, p_metodo text DEFAULT 'flat'::text, p_periodicidade text DEFAULT 'mensal'::text, p_primeiro_vencimento date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
  v_totais numeric[] := '{}';
  v_dias integer;
  v_juros_total numeric;
  v_juros_acum numeric := 0;
  v_base date;
  v_taeg numeric;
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
    v_totais := v_totais || v_total;
    v_itens := v_itens || jsonb_build_object(
      'numero', k,
      'data_vencimento', (v_base + (v_dias * k))::text,
      'capital', v_capital,
      'juros', v_juros,
      'total', v_total,
      'saldo', v_saldo
    );
  end loop;

  v_taeg := private.taeg_efectiva(p_capital, v_totais, v_periodos::integer);

  return jsonb_build_object(
    'prestacoes', v_itens,
    'total_capital', p_capital,
    'total_juros', round(v_total_juros, 2),
    'total_pagar', round(p_capital + v_total_juros, 2),
    'tan', p_taxa_mensal * 12,
    'taxa_periodo', v_i,
    'taeg', v_taeg,
    -- nome antigo, mantido para quem ainda o lê; o valor é já a TAEG efectiva
    'taeg_aproximada', v_taeg
  );
end;
$function$;
