-- DESFAZER (volta como era antes de 15/12/2026). Guarda uma cópia dos vínculos antes de apagar a tabela.
create table if not exists public.colaboradores_unidades_backup_desfazer as select * from public.colaboradores_unidades;
alter table public.colaboradores_unidades_backup_desfazer enable row level security;
alter policy seg_colab_ver on public.colaboradores using (
  (select public.seg_papel()) is not null
  and ((select public.seg_papel()) <> 'RECEPCAO' or (select public.seg_pode('802')))
  and ((select public.seg_eh_global())
       or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
       or lower(trim(coalesce(email, ''))) = lower(trim(coalesce((select auth.jwt() ->> 'email'), '')))));
create or replace function public.equipe_basica()
returns table (id integer, nome text, role text, unidade text, ativo boolean, turno text, desligado_em date, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.role, c.unidade, c.ativo, c.turno, c.desligado_em, c.created_at
  from public.colaboradores c
  where (select public.seg_papel()) is not null
    and ((select public.seg_eh_global()) or public.seg_normalizar(c.unidade) = any ((select public.seg_minhas_unidades())::text[]))
$$;
drop policy if exists colab_unid_ver on public.colaboradores_unidades;
drop function if exists public.equipe_atualizar_vinculado(integer, jsonb);
drop function if exists public.equipe_decidir_vinculo(bigint, boolean, text);
drop function if exists public.equipe_pedidos_listar();
drop function if exists public.equipe_pedir_vinculo(integer, text, text);
drop function if exists public.equipe_tirar_da_unidade(integer, text);
drop function if exists public.equipe_vincular_unidade(integer, text);
drop function if exists public.equipe_conferir_vinculo(integer, text);
drop function if exists public.equipe_achar_por_cpf(text);
drop function if exists public.equipe_vinculo_em_minhas(integer);
drop function if exists public.equipe_principal_em_minhas(integer);
drop table if exists public.colaboradores_unidades;
drop table if exists public.colaboradores_vinculos_pedidos;
drop table if exists public.colaboradores_unidades_log;
notify pgrst, 'reload schema';
