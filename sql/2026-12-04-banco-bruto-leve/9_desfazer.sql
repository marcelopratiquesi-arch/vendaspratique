-- Desfaz o passo 1: apaga só as duas consultas (nenhum dado muda).
-- Atenção: o site publicado com o Banco Bruto leve precisa delas. Voltar o site junto.
drop function if exists public.crm_banco_bruto(text, text, text, boolean, int, int, boolean);
drop function if exists public.crm_banco_bruto_repetidos(text, text[], text[]);
