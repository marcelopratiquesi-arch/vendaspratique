-- DESFAZER o passo 1 (Tecace × Catálogo). Não mexe em vendas, catálogo nem pagamentos: só apaga a tabela de ligação e a consulta.
drop function if exists public.tecace_nomes_pagamentos();
drop table if exists public.tecace_catalogo;
select 'desfeito' as resultado;
