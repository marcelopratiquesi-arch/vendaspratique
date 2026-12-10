-- =====================================================================
-- CPF DO COLABORADOR ACOMPANHA AS VENDAS · DESFAZER (10/12/2026)
-- Tira a regra nova e devolve o CPF do vendedor e o registro dos pagamentos como estavam na cópia do passo 0.
-- Só mexe no vendedor_cpf das vendas e no por_pessoa dos pagamentos. Valor e comissão não mudam.
-- =====================================================================

drop trigger if exists equipe_cpf_acompanha_gatilho on public.colaboradores;
drop function if exists public.equipe_cpf_acompanha();
drop function if exists public.equipe_vendas_do_cpf(text);

update public.vendas v
   set vendedor_cpf = b.vendedor_cpf
  from public.vendas_backup_20261210 b
 where b.id = v.id and v.vendedor_cpf is distinct from b.vendedor_cpf;

update public.comissoes_pagamentos p
   set por_pessoa = b.por_pessoa
  from public.comissoes_pagamentos_backup_20261210 b
 where b.id = p.id and p.por_pessoa is distinct from b.por_pessoa;

select
  (select count(*) from pg_trigger where tgname = 'equipe_cpf_acompanha_gatilho') as gatilho_tem_que_ser_0,
  (select count(*) from public.vendas v join public.vendas_backup_20261210 b on b.id = v.id
    where v.vendedor_cpf is distinct from b.vendedor_cpf) as vendas_diferentes_da_copia;
