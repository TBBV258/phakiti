-- Repõe o EXECUTE por omissão no esquema private: as funções auxiliares das políticas RLS
-- (pode_ler, pode_escrever...) precisam de ser executáveis por authenticated.
-- (Desfaz a última linha da migração anterior; o resultado é igual ao comportamento original.)
alter default privileges in schema private grant execute on functions to public;
