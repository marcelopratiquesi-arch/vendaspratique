-- =====================================================================
-- FICHA DO ALUNO: CONTATOS DO CRM MAIS RÁPIDOS · DESFAZER (10/12/2026)
-- Volta a função crm_contatos_do_aluno para o texto guardado no passo 1 e apaga o índice novo.
-- NÃO mexe em nenhum dado.
-- =====================================================================

do $do$
declare r record;
begin
  if (select count(*) from public.seg_backup_ficha_crm_20261210) = 0 then
    raise exception 'A cópia do passo 1 está vazia. Nada foi desfeito.';
  end if;
  for r in select definicao from public.seg_backup_ficha_crm_20261210 loop
    execute r.definicao;
  end loop;
end
$do$;

drop index if exists public.leads_doc_chave_idx;

-- Tem que dar: funcao_antiga = true · indice = 0
select
  (select prosrc not like '%v_chave%' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'crm_contatos_do_aluno') as funcao_antiga,
  (select count(*) from pg_indexes where schemaname = 'public' and indexname = 'leads_doc_chave_idx') as indice;
