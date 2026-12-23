Projecto: Phakiti — SaaS de microcrédito para Moçambique.
Idioma: UI e comentários em português (PT-MZ). Moeda MZN.
Stack: Vite, React, TypeScript, Tailwind 4, shadcn/ui, TanStack Query, Zod, Supabase.
Regras:
- Dinheiro com decimal.js; nunca number.
- UUID gerado no cliente para registos criados offline.
- Toda a tabela de negócio tem instituicao_id e RLS.
- Operações financeiras são append-only; correcções por estorno.
- Segredos só em Edge Functions.
- Um módulo por pasta em src/modules; componentes shadcn em src/components/ui.
- Cada fase termina com testes e uma demonstração funcional.
- Marcar com TODO(confirmar) tudo o que depende de validação legal.
 
 