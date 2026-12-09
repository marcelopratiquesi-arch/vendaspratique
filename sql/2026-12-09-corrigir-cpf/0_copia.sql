-- =====================================================================
-- CORRIGIR CPF DO ALUNO · PASSO 0 · CÓPIA DE SEGURANÇA (09/12/2026)
-- NÃO muda nenhum dado. Só guarda cópias para comparar e, se precisar, desfazer.
--   1. Cópia da tabela de vendas inteira (vendas_backup_20261209)
--   2. Cópia do CPF de todos os alunos (alunos_cpf_backup_20261209)
--   3. Cópia do texto da trava de pagamento de hoje (seg_backup_trava_pagamento_20261209)
-- No fim mostra quantas linhas foram copiadas (tem que ser igual ao total).
-- =====================================================================

create table if not exists public.vendas_backup_20261209 as select * from public.vendas;
alter table public.vendas_backup_20261209 enable row level security;

create table if not exists public.alunos_cpf_backup_20261209 as select id, cpf, nome from public.alunos;
alter table public.alunos_cpf_backup_20261209 enable row level security;

create table if not exists public.seg_backup_trava_pagamento_20261209 as
select p.proname as funcao, pg_get_functiondef(p.oid) as texto, now() as copiado_em
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'vendas_trava_pagamento';
alter table public.seg_backup_trava_pagamento_20261209 enable row level security;

select
  (select count(*) from public.vendas)                              as vendas_agora,
  (select count(*) from public.vendas_backup_20261209)              as vendas_copia,
  (select count(*) from public.alunos)                              as alunos_agora,
  (select count(*) from public.alunos_cpf_backup_20261209)          as alunos_copia,
  (select count(*) from public.seg_backup_trava_pagamento_20261209) as trava_copiada;
