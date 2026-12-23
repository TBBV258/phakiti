-- Funções de gatilho não se chamam directamente: retira o EXECUTE por omissão (PUBLIC).
-- Os gatilhos continuam a disparar (o PostgreSQL não verifica EXECUTE ao disparar um gatilho).
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.prorettype = 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- Funções criadas no futuro no esquema private também não ficam executáveis por PUBLIC.
alter default privileges in schema private revoke execute on functions from public;
