-- Número de linhas por tabela dos esquemas da aplicação e da autenticação (formato "tabela|linhas").
-- Usado pela cópia de segurança para confirmar que o restauro trouxe todos os dados.
create temp table contagens (tabela text, linhas bigint);
do $$
declare t record;
begin
  for t in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where c.relkind = 'r' and n.nspname in ('public', 'private')
              or (c.relkind = 'r' and n.nspname = 'auth' and c.relname in ('users', 'identities'))
              or (c.relkind = 'r' and n.nspname = 'storage' and c.relname = 'objects') loop
    execute format('insert into contagens select %L, count(*) from %I.%I', t.nspname || '.' || t.relname, t.nspname, t.relname);
  end loop;
end $$;
select tabela || '|' || linhas from contagens order by tabela;
