-- =====================================================================
-- CONFERÊNCIA COM O TECACE · PASSO 1 · TABELA DOS MOTIVOS (10/12/2026, decisões do dono 1-C, 2-B, 3-A, 4-B)
-- Cria UMA tabela nova. NÃO mexe em vendas, valor nem comissão (a marca de conferido continua a de sempre: vendas.conferiu).
-- Cada vez que alguém confere uma venda com a etiqueta do Tecace, fica guardado aqui:
--   - situacao: CONFIRMADA (✓, conferida em lote) · MENSALIDADE ou NAO_ACHADA (⚠️, conferida uma por uma)
--   - motivo: obrigatório nas ⚠️ ("Pagamento em outro dia", "Lançado no aluno errado, já corrigi" ou "Outro: ...")
--   - quem e quando
-- Serve para o relatório por líder (Etapa 2). Só se acrescenta: não tem regra de alterar nem de apagar.
-- Ver: funcionário nas unidades dele (Admin todas). Gravar: quem pode conferir (permissão 405) nas unidades dele.
-- Desfazer: 9_desfazer.sql
-- =====================================================================
create table if not exists public.vendas_conferencia_tecace (
  id bigserial primary key,
  venda_id integer not null,
  unidade text not null,
  situacao text not null check (situacao in ('CONFIRMADA', 'MENSALIDADE', 'NAO_ACHADA')),
  motivo text,
  conferido_por text,
  conferido_email text default (auth.jwt() ->> 'email'),
  criado_em timestamptz not null default now(),
  constraint vendas_conferencia_tecace_motivo check (situacao = 'CONFIRMADA' or coalesce(trim(motivo), '') <> '')
);
create index if not exists vendas_conferencia_tecace_venda_idx on public.vendas_conferencia_tecace (venda_id);
create index if not exists vendas_conferencia_tecace_unidade_idx on public.vendas_conferencia_tecace (unidade, criado_em);

alter table public.vendas_conferencia_tecace enable row level security;

drop policy if exists conf_tecace_ver on public.vendas_conferencia_tecace;
create policy conf_tecace_ver on public.vendas_conferencia_tecace for select to authenticated
  using ((select public.seg_eh_global()) or unidade = any ((select public.seg_minhas_unidades())::text[]));

drop policy if exists conf_tecace_criar on public.vendas_conferencia_tecace;
create policy conf_tecace_criar on public.vendas_conferencia_tecace for insert to authenticated
  with check (
    ((select public.seg_eh_global()) or unidade = any ((select public.seg_minhas_unidades())::text[]))
    and (select public.seg_pode('405'))
  );

-- Conferência: tem que dar tabela = 1, regras = 2, protecao = true
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'vendas_conferencia_tecace') as tabela,
  (select count(*) from pg_policies where tablename = 'vendas_conferencia_tecace') as regras,
  (select relrowsecurity from pg_class where relname = 'vendas_conferencia_tecace') as protecao;
