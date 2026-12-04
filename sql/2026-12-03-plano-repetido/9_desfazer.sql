-- Desfaz o passo 1. NÃO mexe em vendas. A tabela dos motivos fica (é registro); para apagar, tire o "--" da última linha.
drop function if exists public.planos_dos_alunos(text[]);
drop index if exists public.vendas_cpf_idx;
-- drop table if exists public.vendas_repeticao_motivo;
