-- =====================================================================
-- CATÁLOGO POR UNIDADE · PASSO 0 · CÓPIA (11/12/2026, decisão do dono)
-- NÃO MUDA NENHUM DADO. Guarda uma cópia do catálogo antes do passo 1.
-- Tem que dar: copia = 41 (ou o número de itens que o catálogo tiver hoje) e iguais = true
-- =====================================================================
create table if not exists public.catalogo_backup_20261211 as
select * from public.catalogo;

alter table public.catalogo_backup_20261211 enable row level security;

select
  (select count(*) from public.catalogo_backup_20261211) as copia,
  (select count(*) from public.catalogo) as catalogo_hoje,
  (select count(*) from public.catalogo_backup_20261211) = (select count(*) from public.catalogo) as iguais;
