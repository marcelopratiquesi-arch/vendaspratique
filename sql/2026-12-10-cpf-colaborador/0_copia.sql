-- =====================================================================
-- CPF DO COLABORADOR ACOMPANHA AS VENDAS · PASSO 0 · CÓPIA DE SEGURANÇA (10/12/2026)
-- NÃO muda nenhum dado. Só guarda cópias para comparar e, se precisar, desfazer.
--   1. Cópia da tabela de vendas inteira (vendas_backup_20261210)
--   2. Cópia dos pagamentos de comissão aprovados (comissoes_pagamentos_backup_20261210)
--   3. Prévia: vendas cujo CPF do vendedor não é de ninguém da Equipe (hoje: Rubens, 24 vendas)
-- No fim mostra as contagens (cópia tem que ser igual ao total).
-- =====================================================================

create table if not exists public.vendas_backup_20261210 as select * from public.vendas;
alter table public.vendas_backup_20261210 enable row level security;

create table if not exists public.comissoes_pagamentos_backup_20261210 as select * from public.comissoes_pagamentos;
alter table public.comissoes_pagamentos_backup_20261210 enable row level security;

select
  (select count(*) from public.vendas)                                  as vendas_agora,
  (select count(*) from public.vendas_backup_20261210)                  as vendas_copia,
  (select count(*) from public.comissoes_pagamentos)                    as pagamentos_agora,
  (select count(*) from public.comissoes_pagamentos_backup_20261210)    as pagamentos_copia,
  (select count(*) from public.vendas v
    where length(coalesce(v.vendedor_cpf, '')) = 11
      and not exists (select 1 from public.colaboradores c
                       where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = v.vendedor_cpf)) as vendas_com_cpf_antigo;
