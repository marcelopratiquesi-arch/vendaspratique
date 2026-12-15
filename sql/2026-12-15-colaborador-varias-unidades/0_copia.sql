-- =====================================================================
-- COLABORADOR EM VÁRIAS UNIDADES · PASSO 0: CÓPIA DE SEGURANÇA (15/12/2026)
-- Só copia. Não muda nada. Rode antes do passo 1.
-- =====================================================================
create table if not exists public.colaboradores_backup_20261215 as select * from public.colaboradores;
alter table public.colaboradores_backup_20261215 enable row level security;

create table if not exists public.seg_backup_equipe_unidades_20261215 as
  select tablename, policyname, cmd, qual, now() as copiado_em from pg_policies
  where schemaname = 'public' and tablename = 'colaboradores';
alter table public.seg_backup_equipe_unidades_20261215 enable row level security;

-- Conferência (MANDE ESTE RESULTADO): as duas contagens da cópia têm que ser iguais às de hoje
select 'colaboradores na cópia' as item, count(*)::text as valor from public.colaboradores_backup_20261215
union all select 'colaboradores hoje', count(*)::text from public.colaboradores
union all select 'regras copiadas', count(*)::text from public.seg_backup_equipe_unidades_20261215
union all select 'regra seg_colab_ver existe', (count(*) = 1)::text from pg_policies where schemaname = 'public' and tablename = 'colaboradores' and policyname = 'seg_colab_ver';
