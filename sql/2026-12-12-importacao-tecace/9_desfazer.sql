-- Desfaz o registro das importações: apaga só a tabela nova tecace_importacoes. Não mexe em mais nada.
drop table if exists public.tecace_importacoes;
select 'tabela apagada' as item, (to_regclass('public.tecace_importacoes') is null) as ok;
