-- =====================================================================
-- DOCUMENTO DE FORA DO BRASIL (EUA, Argentina, passaporte) · PASSO 0 · CÓPIA (10/12/2026)
-- NÃO MUDA NENHUM DADO. Guarda o texto de hoje das funções que vão ser ajustadas
-- (é o que o 9_desfazer.sql usa para voltar) e confere que nenhum aluno tem documento diferente de CPF.
-- Tem que dar: funcoes_copiadas = 11 · alunos_sem_cpf_de_11 = 0 · tamanho_campo_cpf = 11
-- =====================================================================

create table if not exists public.seg_backup_doc_estrangeiro_20261210 as
select p.proname::text as funcao, pg_get_functiondef(p.oid) as definicao, now() as copiado_em
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('aluno_cpf_valido', 'vendas_do_aluno', 'planos_dos_alunos', 'excluir_aluno_seguro',
                    'corrigir_cpf_aluno', 'corrigir_cpf_aluno_previa', 'listar_alunos_360', 'crm_compras_de_plano',
                    'crm_contatos_do_aluno', 'crm_cpfs_existentes', 'nc_bloqueado');

alter table public.seg_backup_doc_estrangeiro_20261210 enable row level security;

select
  (select count(*) from public.seg_backup_doc_estrangeiro_20261210) as funcoes_copiadas,
  (select count(*) from public.alunos where length(regexp_replace(coalesce(cpf, ''), '\D', '', 'g')) <> 11) as alunos_sem_cpf_de_11,
  (select character_maximum_length from information_schema.columns
    where table_schema = 'public' and table_name = 'alunos' and column_name = 'cpf') as tamanho_campo_cpf;
