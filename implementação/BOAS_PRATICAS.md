# Revisão de boas práticas (30/12/2026)

Revisão feita por quatro revisores independentes, cada um sobre um tema:
1. a lista de 20 verificações antes de publicar;
2. as 15 boas práticas de uma plataforma de recolha de lixo com vários operadores (Recolixo), adaptadas ao microcrédito;
3. as práticas necessárias em microcrédito que ainda faltam;
4. a experiência de utilização e a acessibilidade do site publicado.

Os pontos marcados "por confirmar" precisam de revisão jurídica antes de serem tratados como regra.

## Aplicado nesta revisão

**Páginas e motores de busca**
- Uma página por rota pública (/login, /registar, /termos…), que responde 200 em vez de 404.
- robots.txt e sitemap.xml gerados no build.
- Endereço canónico e imagem de partilha.
- Título próprio em cada página.
- "noindex" no portal.
- Página "Página não encontrada".

**Erros**
- Protecção contra ecrã branco: um erro numa página mostra "Recarregar".
- Depois de uma actualização do site, a página recarrega sozinha uma vez.
- O detalhe do empréstimo mostra o erro ou "não encontrado", em vez de ficar a carregar.

**Documentos entregues a clientes**
- O texto interno "TODO(confirmar)" deixou de aparecer nos PDFs: FINC, acordo de pagamento, recibo, reclamação e relatório mensal de reclamações.

**Afirmações públicas**
- A descrição do site já não diz "Conforme com Aviso 8 e 9/GBM/2020" nem "Conforme com a lei".
- O simulador da página inicial mostra a TAN.

**Acessibilidade**
- Atalho "Saltar para o conteúdo" na página inicial e no portal.
- Os erros dos formulários ficam ligados ao campo, para o leitor de ecrã os anunciar.
- "Indique o email." quando o campo está vazio.
- Botões de ícone com 44 px no telemóvel.
- Botões do método no simulador e deslizadores maiores.

**Páginas legais**
- O cabeçalho já não sai do ecrã no telemóvel.
- A política de privacidade menciona o Plausible.

**Sem ligação**
- Ao sair com operações por enviar, aparece um aviso antes de terminar a sessão.

**Cobrança no terreno** (prática 15 da Recolixo)
- Novos resultados de visita: cliente ausente, garantia não encontrada, mudou de morada, negócio fechado.

## Encontrado e por decidir

- **TAEG mal calculada.**
  - A fórmula actual (juros ÷ capital ÷ duração × 12) dá valores menores do que a TAN nos planos Price e Saldo devedor. Por exemplo, a 5% ao mês em 12 meses dá 35,4%, quando a TAEG efectiva é cerca de 79,6%.
  - A fórmula está no ecrã (`src/lib/amortizacao.ts`) e na base de dados (`simular_emprestimo`), e aparece na FINC.
  - Proposta: TIR das prestações anualizada, `(1 + i)^períodos − 1`, incluindo comissões, nos dois lados e nos testes. Fórmula legal por confirmar.
  - Até lá, a página inicial só mostra a TAN.
- **Dados da entidade nas páginas legais.** Termos e privacidade mostram "[Denominação…]", "[NUIT]" e "[email]" (`src/pages/legal/constantes.ts`). É preciso o nome legal, o NUIT, a morada e os emails.
- **Protecção do registo.**
  - Captcha (Turnstile ou hCaptcha) no registo, na entrada e na recuperação.
  - SMTP próprio no Supabase Auth.
  - Limites de pedidos.
  - Precisam de contas nesses serviços.
- **Sessões.** Expiração por inactividade (por exemplo, 12 h) e validade do link de recuperação de 1 h, a definir no painel do Supabase.
- **Eliminação de dados.**
  - Pedido de eliminação de conta dentro da aplicação.
  - Anonimização de clientes finais depois do prazo de conservação, que está por confirmar.

## Práticas da Recolixo adaptadas ao microcrédito

| # | Prática | Estado no Phakiti | Próximo passo |
|---|---|---|---|
| 1 | Isolamento por operador (RLS) | Feito, com testes | — |
| 2 | Papéis separados | Feito | — |
| 3 | Dados de localização protegidos | Em falta: morada e telefone visíveis a todos os papéis com `clientes.ler` | Oficial responsável pelo cliente (`clientes.oficial_id`); contacto só por função que regista a consulta |
| 4 | Verificação de documentos | Clientes: feito (desembolso exige documentos verificados). Instituições: activas logo no registo | Estado "por verificar" e verificação do registo no BM pelo Super Admin |
| 5 | Pagamentos certificados | Manual, com comprovativo M-Pesa | Integração M-Pesa/e-Mola por Edge Function |
| 6 | Prova de serviço (GPS, hora, código) | Parcial: comprovativo e confirmação pelo caixa | Meio de pagamento (numerário/M-Pesa/e-Mola/banco), GPS e hora no dispositivo, código do cliente em cobranças em numerário |
| 7 | Limites de pedidos | Parcial: limites do Supabase Auth | Captcha; limite por utilizador nas funções sensíveis |
| 8 | Auditoria imutável | Feito para alterações | Registar também consultas de dados sensíveis |
| 9 | Pedido em até 3 passos | Feito (simulador) | — |
| 10 | Modo offline no terreno | Parcial: clientes, pagamentos, documentos | Contactos e visitas de cobrança offline, com foto |
| 11 | Ecrã para trabalho ao sol | Parcial | "Modo campo": botões ≥ 48 px, alto contraste |
| 12 | Preço transparente antes de confirmar | Feito (simulador e FINC) | Corrigir a TAEG; incluir comissões e seguro no custo total |
| 13 | Lembretes automáticos | Só links WhatsApp manuais | SMS/WhatsApp D-3, D0, D+7 por Edge Function, com recusa do cliente |
| 14 | Serviço recorrente | Prestações: feito | Botão "Renovar" para bons clientes |
| 15 | Reporte rápido de excepções | Feito nesta revisão (novos resultados) | Foto e GPS na visita |

## 10 práticas de microcrédito em falta (por ordem de necessidade)

1. **Prevenção de branqueamento de capitais (BC/FT).**
   - Base: Lei n.º 14/2023 (alterada pela Lei n.º 3/2024), Decreto n.º 53/2023 e Aviso n.º 10/GBM/2024. A aplicação aos operadores de microcrédito está por confirmar.
   - Falta:
     - PEP, risco BC e origem dos fundos no cliente;
     - triagem contra listas de sanções;
     - alertas (numerário acima de um limite, fraccionamento);
     - registo das comunicações ao GIFiM;
     - papel `compliance`.
2. **Capacidade de pagamento e sobreendividamento** (Cerise+SPTF, norma 2; Aviso n.º 8/GBM/2020 por confirmar).
   - Falta:
     - análise de receitas, despesas e outras dívidas;
     - rácio prestação/rendimento máximo por produto, que bloqueia a aprovação salvo justificação.
3. **Central de Registo de Crédito** (Aviso n.º 12/GBM/2024; aplicação ao microcrédito por confirmar).
   - Falta:
     - consulta registada antes de aprovar acima de um valor;
     - envio mensal no formato do Banco de Moçambique.
4. **Provisões por classe de risco** (Aviso n.º 16/GBM/2013 por confirmar).
   - Falta:
     - percentagens por classe, com e sem garantia;
     - provisão mensal congelada no fecho do mês;
     - relatório de provisões.
5. **Separação de funções (quatro olhos).**
   - Falta impedir que a mesma pessoa:
     - crie e aprove um empréstimo;
     - aprove e desembolse;
     - registe e confirme um pagamento;
     - proponha e decida um abate.
   - Também falta dupla aprovação acima de um valor. Hoje o administrador fica fora das alçadas.
6. **Gestão de caixa e fecho diário.**
   - Falta:
     - abertura e fecho de caixa por utilizador;
     - contagem e diferença;
     - validação pelo supervisor;
     - meio de pagamento em cada pagamento;
     - conciliação com M-Pesa, e-Mola e banco.
7. **Transparência** (Cerise+SPTF, norma 3).
   - Falta:
     - FINC no modelo oficial com registo da entrega;
     - simulação de liquidação antecipada;
     - prazo de desistência por produto.
8. **Protecção de dados e consentimento.**
   - Base: lei de protecção de dados aprovada em Dezembro de 2026 (publicação por confirmar) e Lei n.º 3/2017.
   - Falta:
     - consentimento por finalidade (dados, CRC, SMS);
     - prazos de conservação com anonimização;
     - pedido de acesso do titular.
9. **Cobrança ética** (Cerise+SPTF, norma 4).
   - Falta:
     - horário e número máximo de contactos por dia;
     - código de conduta aceite por cada utilizador;
     - reclamações sobre cobrança ligadas ao agente.
10. **Desempenho social e carteira por oficial.**
    - Falta:
      - oficial responsável pelo empréstimo;
      - zona rural ou urbana;
      - retenção e abandono;
      - satisfação;
      - PAR 30+ por oficial;
      - limite de carteira por oficial.

**Fontes:**
- bancomoc.mz:
  - Lei n.º 14/2023 e Lei n.º 3/2024;
  - Decretos n.º 53 e 54/2023;
  - Avisos n.º 8, 9 e 10/2020, n.º 12/GBM/2024 e n.º 5/GBM/2018.
- millenniumbim.co.mz: Aviso n.º 10/GBM/2024.
- Cerise+SPTF Universal Standards (ada-microfinance.org).
- Client Protection Principles.
