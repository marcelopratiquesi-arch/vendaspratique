-- =====================================================================
-- CORRIGIR CPF DO ALUNO · PASSO 2 · CONFERÊNCIA (só leitura, pode rodar quando quiser)
-- Compara as vendas de AGORA com a cópia do passo 0, por unidade e por vendedor.
-- Resultado esperado: os números de "agora" iguais aos da "copia" (diferenca = 0 em tudo).
-- Vendas lançadas depois da cópia aparecem como diferença (normal, é venda nova).
-- No fim: as correções de CPF já feitas (quem, quando, de qual para qual, motivo).
-- =====================================================================

with copia as (
  select upper(trim(unidade)) as unidade, count(*) as qtd, sum(coalesce(comissao, 0)) as comissao, sum(coalesce(valor, 0)) as valor
  from public.vendas_backup_20261209 group by 1
), agora as (
  select upper(trim(v.unidade)) as unidade, count(*) as qtd, sum(coalesce(v.comissao, 0)) as comissao, sum(coalesce(v.valor, 0)) as valor
  from public.vendas v where v.id in (select id from public.vendas_backup_20261209) group by 1
)
select 'POR UNIDADE' as bloco, coalesce(c.unidade, a.unidade) as quem,
       c.qtd as qtd_copia, a.qtd as qtd_agora, c.comissao as comissao_copia, a.comissao as comissao_agora,
       coalesce(a.comissao, 0) - coalesce(c.comissao, 0) as diferenca
from copia c full join agora a on a.unidade = c.unidade
union all
select 'POR VENDEDOR', coalesce(c.vendedor, a.vendedor), c.qtd, a.qtd, c.comissao, a.comissao,
       coalesce(a.comissao, 0) - coalesce(c.comissao, 0)
from (select upper(trim(vendedor)) as vendedor, count(*) qtd, sum(coalesce(comissao, 0)) comissao
      from public.vendas_backup_20261209 group by 1) c
full join (select upper(trim(vendedor)) as vendedor, count(*) qtd, sum(coalesce(comissao, 0)) comissao
           from public.vendas where id in (select id from public.vendas_backup_20261209) group by 1) a
  on a.vendedor = c.vendedor
where coalesce(a.comissao, 0) <> coalesce(c.comissao, 0) or coalesce(a.qtd, 0) <> coalesce(c.qtd, 0)
union all
select 'CPF CORRIGIDO', nome_aluno || ' · ' || cpf_afetado || ' → ' || (dados_novos ->> 'cpf'),
       (dados_novos ->> 'vendas')::bigint, null, null, null, null
from public.alunos_auditoria where acao = 'CORRIGIR_CPF'
order by 1, 2;
-- Leitura: o bloco POR UNIDADE mostra todas as unidades (diferenca = 0).
-- O bloco POR VENDEDOR só aparece se algum vendedor mudou (o certo é NÃO aparecer nenhum).
