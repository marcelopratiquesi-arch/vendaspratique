-- =====================================================================
-- NUTRI COMO PRODUTO NO CATÁLOGO · PASSO 0 · CÓPIA (10/12/2026, Etapa 2, decisão do dono)
-- NÃO MUDA NENHUM DADO. Guarda o texto de hoje das 4 funções que vão ser ajustadas
-- (é o que o 9_desfazer.sql usa para voltar) e mostra o número de referência da conferência.
-- Tem que dar: funcoes_copiadas = 4 · anote o alunos_com_nutri_como_ultimo_plano (em 10/12 era 618 ou perto)
-- =====================================================================

create table if not exists public.seg_backup_nutri_produto_20261210 as
select p.proname::text as funcao, pg_get_functiondef(p.oid) as definicao, now() as copiado_em
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('crm_compras_de_plano', 'crm_migracao_alunos', 'listar_alunos_360', 'planos_dos_alunos');

alter table public.seg_backup_nutri_produto_20261210 enable row level security;

-- Alunos cujo último "plano" é um Nutri sozinho (o número NÃO pode mudar quando o Nutri virar Produto)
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
  (select count(*) from public.seg_backup_nutri_produto_20261210) as funcoes_copiadas,
  (select count(*) from ult where eh_nutri) as alunos_com_nutri_como_ultimo_plano,
  (select count(*) from ult) as alunos_com_plano;
