-- =====================================================================
-- NUTRI COMO PRODUTO · DESFAZER (10/12/2026)
-- Volta as 4 funções para o texto guardado no passo 0. NÃO mexe em vendas nem no catálogo.
-- Atenção: se o Nutri já estiver como Produto no catálogo, volte ele para Plano ANTES
-- (senão quem tem Nutri entra na Migração como "sem Nutri").
-- =====================================================================
do $do$
declare r record;
begin
  if (select count(*) from public.seg_backup_nutri_produto_20261210) = 0 then
    raise exception 'A cópia do passo 0 está vazia. Nada foi desfeito.';
  end if;
  for r in select funcao, definicao from public.seg_backup_nutri_produto_20261210 loop
    execute r.definicao;
  end loop;
end
$do$;

drop function if exists public.catalogo_nutri_por_grupo();

-- Tem que dar 0
select count(*) as funcoes_ainda_com_a_regra_nova
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosrc ilike '%catalogo_grupos%'
  and p.proname in ('crm_compras_de_plano', 'crm_migracao_alunos', 'listar_alunos_360', 'planos_dos_alunos');
