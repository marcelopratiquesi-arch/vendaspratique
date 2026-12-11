-- ============================================================
-- DESFAZER o passo 1 da aba Renovação: volta a função crm_banco_bruto exatamente como estava (cópia do passo 0).
-- Os contatos com a etiqueta RENOVACAO continuam como estão (só voltariam a aparecer no Banco Bruto quando ficassem sem dona).
-- ============================================================
do $$
declare v_def text;
begin
  select definicao into v_def from public.seg_backup_crm_renovacao_20261210 where funcao = 'crm_banco_bruto' limit 1;
  if v_def is null then
    raise exception 'Cópia do passo 0 não encontrada. Nada foi mudado.';
  end if;
  execute v_def;
end $$;

notify pgrst, 'reload schema';

select p.proname as funcao,
       position('''RENOVACAO''' in pg_get_functiondef(p.oid)) > 0 as ainda_tem_renovacao
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'crm_banco_bruto';
