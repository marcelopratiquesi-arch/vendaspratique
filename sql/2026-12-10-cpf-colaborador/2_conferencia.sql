-- =====================================================================
-- CPF DO COLABORADOR ACOMPANHA AS VENDAS · PASSO 2 · CONFERÊNCIA (10/12/2026)
-- Só leitura. Compara a cópia do passo 0 com o banco de agora.
-- Tem que dar: diferença 0 em TODAS as linhas de valor e comissão (por unidade e por vendedor).
-- A última linha mostra quantas vendas tiveram o CPF do vendedor trocado (hoje: 24, Rubens).
-- =====================================================================

with antes as (
  select unidade, vendedor, count(*) qtd, sum(public.seg_numero(valor::text)) valor, sum(public.seg_numero(comissao::text)) comissao
    from public.vendas_backup_20261210 group by 1, 2
), agora as (
  select unidade, vendedor, count(*) qtd, sum(public.seg_numero(valor::text)) valor, sum(public.seg_numero(comissao::text)) comissao
    from public.vendas where id in (select id from public.vendas_backup_20261210) group by 1, 2
)
select 'por vendedor (linhas com diferença)' as item,
       count(*)::text as resultado
  from ((select * from antes except select * from agora) union all (select * from agora except select * from antes)) dif
union all
select 'total valor antes x agora',
       (select sum(public.seg_numero(valor::text)) from public.vendas_backup_20261210)::text || ' x ' ||
       (select sum(public.seg_numero(valor::text)) from public.vendas where id in (select id from public.vendas_backup_20261210))::text
union all
select 'total comissão antes x agora',
       (select sum(public.seg_numero(comissao::text)) from public.vendas_backup_20261210)::text || ' x ' ||
       (select sum(public.seg_numero(comissao::text)) from public.vendas where id in (select id from public.vendas_backup_20261210))::text
union all
select 'pagamentos: total antes x agora',
       (select sum(total) from public.comissoes_pagamentos_backup_20261210)::text || ' x ' ||
       (select sum(total) from public.comissoes_pagamentos)::text
union all
select 'vendas que só trocaram o CPF do vendedor',
       (select count(*) from public.vendas v join public.vendas_backup_20261210 b on b.id = v.id
         where v.vendedor_cpf is distinct from b.vendedor_cpf)::text
union all
select 'vendas que mudaram ALGO ALÉM do CPF do vendedor (tem que ser 0)',
       (select count(*) from public.vendas v join public.vendas_backup_20261210 b on b.id = v.id
         where (to_jsonb(v) - 'vendedor_cpf') is distinct from (to_jsonb(b) - 'vendedor_cpf'))::text;
