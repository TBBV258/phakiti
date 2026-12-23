-- Três chaves estrangeiras compostas ficaram sem índice na ordem das suas colunas.
-- Os índices compostos também servem as procuras só pela primeira coluna,
-- por isso os dois índices simples criados antes deixam de ser precisos.
create index if not exists pagamento_alocacoes_pagamento_id_instituicao_id_idx on public.pagamento_alocacoes (pagamento_id, instituicao_id);
create index if not exists pagamentos_emprestimo_id_instituicao_id_idx on public.pagamentos (emprestimo_id, instituicao_id);
create index if not exists renegociacoes_emprestimo_id_instituicao_id_idx on public.renegociacoes (emprestimo_id, instituicao_id);
drop index if exists public.pagamento_alocacoes_pagamento_id_idx;
drop index if exists public.pagamentos_emprestimo_id_idx;
