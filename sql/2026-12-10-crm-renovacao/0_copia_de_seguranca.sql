-- ============================================================
-- CRM: ABA RENOVAÇÃO — passo 0 (cópia de segurança). Decisão do dono, 10/12/2026 (regra 35).
-- Só copia: não muda nada. Rodar ANTES do 1. Supabase → SQL Editor → colar tudo → Run.
-- Guarda o texto atual da função crm_banco_bruto (a lista do Banco Bruto), para o 9_desfazer.sql poder voltar.
-- ============================================================
create table if not exists public.seg_backup_crm_renovacao_20261210 as
select p.proname::text as funcao, pg_get_functiondef(p.oid) as definicao, now() as copiado_em
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'crm_banco_bruto';

-- Conferência: deve aparecer 1 linha (crm_banco_bruto) com tem_os_3_tipos = true
select funcao,
       position('''MIGRACAO'', ''RESGATE'', ''WELLHUB''' in definicao) > 0 as tem_os_3_tipos,
       copiado_em
from public.seg_backup_crm_renovacao_20261210;
