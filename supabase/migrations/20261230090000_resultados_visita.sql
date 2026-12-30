-- Resultados de contacto próprios das visitas no terreno (boas práticas de recolha no
-- terreno: reportar a excepção logo, sem texto livre). Só acrescenta valores.
alter type public.resultado_contacto_cobranca add value if not exists 'cliente_ausente' before 'outro';
alter type public.resultado_contacto_cobranca add value if not exists 'garantia_nao_encontrada' before 'outro';
alter type public.resultado_contacto_cobranca add value if not exists 'mudou_morada' before 'outro';
alter type public.resultado_contacto_cobranca add value if not exists 'negocio_fechado' before 'outro';
