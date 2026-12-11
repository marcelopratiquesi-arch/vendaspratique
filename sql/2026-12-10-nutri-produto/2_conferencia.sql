-- =====================================================================
-- NUTRI COMO PRODUTO · PASSO 2 · CONFERÊNCIA (só leitura, 10/12/2026)
-- Rodar DEPOIS de trocar o PRATIQUE NUTRI e o NUTRI GYMPASS para Produto no catálogo.
-- Tem que dar: alunos_com_nutri_como_ultimo_plano = o mesmo número anotado no passo 0
--              nutri_como_produto_no_grupo = quantos itens você trocou (todos no grupo "Só Nutri adicional")
--              nutri_produto_sem_grupo = 0  (Nutri como produto SEM o grupo sairia das metas e da Migração)
-- =====================================================================
with nutri as (select g.id from public.catalogo_grupos g where g.conta_como = 'NUTRI'),
vp as (
  select v.cpf, v.produto, v.data, v.id, (c.grupo_id in (select id from nutri)) as eh_nutri
  from public.vendas v
  join public.catalogo c on upper(trim(c.nome)) = upper(trim(v.produto))
  where (lower(c.tipo) = 'plano' or c.grupo_id in (select id from nutri))
    and coalesce(v.cpf, '') <> ''
),
ult as (select distinct on (cpf) cpf, eh_nutri from vp order by cpf, data desc, id desc)
select
  (select count(*) from ult where eh_nutri) as alunos_com_nutri_como_ultimo_plano,
  (select count(*) from public.catalogo c where lower(c.tipo) <> 'plano' and c.grupo_id in (select id from nutri)) as nutri_como_produto_no_grupo,
  (select count(*) from public.catalogo c where lower(c.tipo) <> 'plano' and upper(c.nome) like '%NUTRI%'
     and (c.grupo_id is null or c.grupo_id not in (select id from nutri))) as nutri_produto_sem_grupo,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosrc ilike '%catalogo_grupos%'
      and p.proname in ('crm_compras_de_plano', 'crm_migracao_alunos', 'listar_alunos_360', 'planos_dos_alunos')) as funcoes_com_a_regra;
