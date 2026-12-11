-- CONFERÊNCIA COM O TECACE · DESFAZER (apaga a tabela dos motivos; as vendas e a marca de conferido NÃO mudam)
drop table if exists public.vendas_conferencia_tecace;
select (select count(*) from information_schema.tables where table_name = 'vendas_conferencia_tecace') as tabela_apagada_se_zero;
