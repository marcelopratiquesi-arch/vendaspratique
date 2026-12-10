-- =====================================================================
-- DOCUMENTO DE FORA DO BRASIL · DESFAZER (10/12/2026)
-- Volta as funções para o texto guardado no passo 0 e apaga as funções novas doc_chave/doc_completo.
-- NÃO apaga nenhum aluno. Atenção: se já houver aluno cadastrado com documento de fora,
-- ele continua no cadastro, mas o banco volta a tratá-lo como "sem CPF" (a venda dele não fecha).
-- =====================================================================

do $do$
declare r record;
begin
  if (select count(*) from public.seg_backup_doc_estrangeiro_20261210) = 0 then
    raise exception 'A cópia do passo 0 está vazia. Nada foi desfeito.';
  end if;
  for r in select funcao, definicao from public.seg_backup_doc_estrangeiro_20261210 loop
    execute r.definicao;
  end loop;
end
$do$;

drop function if exists public.doc_completo(text);
drop function if exists public.doc_chave(text);

-- Tem que dar 0
select count(*) as funcoes_ainda_com_a_regra_nova
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosrc like '%doc_c%';
