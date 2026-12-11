-- ============================================================
-- CRM: ABA RENOVAÇÃO — passo 1 (decisão do dono, 10/12/2026, regra 35).
-- O aluno puxado na aba Renovação vira contato do funil com a etiqueta RENOVACAO. Quando a rotina automática tira
-- a dona dele (ex.: 3 dias sem caminho), ele deve voltar para a ABA RENOVAÇÃO, e não para o Banco Bruto, igual à
-- Migração, ao Resgate e ao Wellhub. Este passo acrescenta 'RENOVACAO' na lista de tipos que o Banco Bruto deixa de fora.
-- Usa o texto que JÁ ESTÁ no banco (não reescreve a função): troca só esse trecho. Se não achar o trecho
-- exatamente 1 vez, PARA com erro e não muda nada. Não mexe em nenhum contato, venda ou comissão.
-- Antes: 0_copia_de_seguranca.sql. Desfazer: 9_desfazer.sql.
-- ============================================================
do $$
declare
  v_def text;
  v_velho text := $t$not in ('MIGRACAO', 'RESGATE', 'WELLHUB')$t$;
  v_novo  text := $t$not in ('MIGRACAO', 'RESGATE', 'WELLHUB', 'RENOVACAO')$t$;
  v_qtd int;
begin
  if not exists (select 1 from public.seg_backup_crm_renovacao_20261210) then
    raise exception 'Rode antes o passo 0 (cópia de segurança). Nada foi mudado.';
  end if;
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'crm_banco_bruto';
  if v_def is null then
    raise exception 'Função crm_banco_bruto não encontrada. Nada foi mudado.';
  end if;
  v_qtd := (length(v_def) - length(replace(v_def, v_velho, ''))) / length(v_velho);
  if v_qtd <> 1 then
    raise exception 'Esperava achar o trecho dos tipos 1 vez, achei %. Nada foi mudado.', v_qtd;
  end if;
  execute replace(v_def, v_velho, v_novo);
end $$;

notify pgrst, 'reload schema';

-- Conferência: deve aparecer tem_renovacao = true
select p.proname as funcao,
       position('''RENOVACAO''' in pg_get_functiondef(p.oid)) > 0 as tem_renovacao
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'crm_banco_bruto';
