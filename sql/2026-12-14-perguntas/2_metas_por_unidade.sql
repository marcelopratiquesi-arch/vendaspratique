-- =====================================================================
-- METAS: CADA UM VÊ SÓ AS DAS UNIDADES DELE · PASSO 2 (14/12/2026, decisão do dono 2-A)
-- Antes: qualquer login lia as metas da rede inteira. Agora: Admin todas; Mentor as dele; Líder e Recepção a própria.
-- Só troca a regra de LEITURA. Nenhuma meta muda e quem grava continua igual.
-- A regra de hoje fica guardada em seg_backup_metas_ver_20261214. Desfazer: 9_desfazer.sql
-- =====================================================================
create table if not exists public.seg_backup_metas_ver_20261214 as
  select policyname, cmd, qual, now() as copiado_em from pg_policies where schemaname = 'public' and tablename = 'metas_unidades' and policyname = 'metas_ver';
alter table public.seg_backup_metas_ver_20261214 enable row level security;

alter policy metas_ver on public.metas_unidades
  using ((select public.seg_eh_global()) or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[]));

-- Conferência (MANDE ESTE RESULTADO): copia = 1, regra_nova = true, metas = o mesmo total de antes
select (select count(*) from public.seg_backup_metas_ver_20261214) as copia,
       (select qual like '%seg_minhas_unidades%' from pg_policies where tablename = 'metas_unidades' and policyname = 'metas_ver') as regra_nova,
       (select count(*) from public.metas_unidades) as metas;
