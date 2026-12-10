-- =====================================================================
-- DESFAZER o plano do Tecace (10/12/2026)
-- Apaga só a tabela nova alunos_pagamentos_tecace (e os pagamentos importados nela).
-- Não mexe em alunos, vendas nem comissão. A situação "ATIVO" gravada nos alunos pela importação
-- continua (é o mesmo campo que a importação de alunos já usava).
-- =====================================================================
-- Passo 2 (estorno): a função sai junto
drop function if exists public.pag_tecace_atualizar_status(jsonb);
drop table if exists public.alunos_pagamentos_tecace;

select 'tabela apagada' as item, (to_regclass('public.alunos_pagamentos_tecace') is null) as ok
union all select 'função do estorno apagada', not exists (select 1 from pg_proc where proname = 'pag_tecace_atualizar_status');
