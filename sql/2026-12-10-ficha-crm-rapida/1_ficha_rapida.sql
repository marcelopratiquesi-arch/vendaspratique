-- =====================================================================
-- FICHA DO ALUNO: CONTATOS DO CRM MAIS RÁPIDOS · PASSO 1 (10/12/2026)
-- NÃO MUDA NENHUM DADO (nenhum contato, venda ou aluno).
-- Problema: a consulta crm_contatos_do_aluno (aba Contatos da ficha do aluno) passou a
-- conferir o documento de TODOS os ~49.500 contatos do CRM a cada ficha aberta, depois da
-- mudança do documento de fora (10/12). Com o banco ocupado, estourava o tempo (erro 500 no console)
-- e a ficha caía na busca direta (que só enxerga a unidade de quem abre).
-- O que este passo faz:
--   a) guarda o texto de hoje da função (para o 9_desfazer.sql);
--   b) cria um índice (como o índice de um livro) pela chave do documento dos contatos;
--   c) reescreve a função para usar o índice. O resultado é o mesmo de antes.
-- Tem que dar no fim: copia = 1 · indice = 1 · funcao_nova = true
-- =====================================================================

-- a) Cópia do texto de hoje
create table if not exists public.seg_backup_ficha_crm_20261210 as
select p.proname::text as funcao, pg_get_functiondef(p.oid) as definicao, now() as copiado_em
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'crm_contatos_do_aluno';

alter table public.seg_backup_ficha_crm_20261210 enable row level security;

-- b) Índice pela chave do documento (mesma regra doc_chave do sistema)
create index if not exists leads_doc_chave_idx on public.leads (public.doc_chave(cpf));

-- c) Função: calcula a chave do documento procurado UMA vez e busca pelo índice
create or replace function public.crm_contatos_do_aluno(p_cpf text, p_tel8 text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_leads jsonb;
  v_hist jsonb;
  v_chave text := public.doc_chave(p_cpf);
begin
  if not public.crm_eh_funcionario() then
    raise exception 'Acesso negado: somente funcionários.';
  end if;

  with achados as (
    select l.id from public.leads l
    where coalesce(v_chave, '') <> '' and public.doc_chave(l.cpf) = v_chave
    union
    select l.id from public.leads l
    where coalesce(p_tel8, '') <> '' and l.telefone::text like '%' || p_tel8 || '%'
  )
  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc), '[]'::jsonb) into v_leads
  from public.leads l
  where l.id in (select id from achados);

  select coalesce(jsonb_agg(to_jsonb(h) order by h.data_registro desc), '[]'::jsonb) into v_hist
  from public.historico_leads h
  where h.lead_id in (select e->>'id' from jsonb_array_elements(v_leads) e);

  return jsonb_build_object('leads', v_leads, 'historico', v_hist);
end;
$function$;

-- Conferência
select
  (select count(*) from public.seg_backup_ficha_crm_20261210) as copia,
  (select count(*) from pg_indexes where schemaname = 'public' and indexname = 'leads_doc_chave_idx') as indice,
  (select prosrc like '%v_chave%' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'crm_contatos_do_aluno') as funcao_nova;
