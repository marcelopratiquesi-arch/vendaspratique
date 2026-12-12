-- =====================================================================
-- REGISTRO DAS IMPORTAÇÕES DO FATURAMENTO (decisão do dono, 12/12/2026)
-- Cria UMA tabela nova, pequena, que anota cada importação da planilha do Tecace (quem, quando, até que dia ia).
-- Serve para a aba Pendências mostrar "o dia que fez e o dia que não fez" de cada unidade.
-- NÃO mexe em vendas, comissão, pagamentos nem em nenhuma tabela que já existe (só LÊ alunos_pagamentos_tecace
-- para preencher o passado: uma linha por unidade e dia em que entrou pagamento novo).
-- Pode rodar mais de uma vez. Como rodar: Supabase → SQL Editor → colar tudo → Run.
-- =====================================================================

create table if not exists public.tecace_importacoes (
  id bigint generated always as identity primary key,
  unidade text not null,                     -- nome da unidade do sistema, sem acento e em maiúsculas (como em alunos_pagamentos_tecace)
  quando timestamptz not null default now(), -- hora da importação
  dia date not null default ((now() at time zone 'America/Sao_Paulo')::date), -- dia da importação (horário de Brasília)
  por text default lower(auth.jwt() ->> 'email'),
  ate date,                                  -- último dia de pagamento que a planilha trazia
  linhas int not null default 0,             -- pagamentos na planilha para esta unidade
  origem text not null default 'tela'        -- 'tela' = importação feita no sistema; 'historico' = reconstruída do que já estava guardado
);
create index if not exists tecace_importacoes_unidade_idx on public.tecace_importacoes (unidade, dia desc);

alter table public.tecace_importacoes enable row level security;

drop policy if exists tecace_imp_ver on public.tecace_importacoes;
create policy tecace_imp_ver on public.tecace_importacoes for select to authenticated
  using ((select public.seg_papel()) is not null);

drop policy if exists tecace_imp_criar on public.tecace_importacoes;
create policy tecace_imp_criar on public.tecace_importacoes for insert to authenticated
  with check (
    (select public.seg_papel()) is not null
    and (
      (select public.seg_eh_global())
      or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
    )
  );
-- Sem regra de alterar nem de apagar: o registro fica como aconteceu.
grant select, insert on public.tecace_importacoes to authenticated;

-- Passado: uma linha por unidade e dia em que entraram pagamentos novos (só se a tabela ainda está vazia)
insert into public.tecace_importacoes (unidade, quando, dia, por, ate, linhas, origem)
select p.unidade,
       max(p.importado_em),
       (p.importado_em at time zone 'America/Sao_Paulo')::date,
       max(p.importado_por),
       max(p.data),
       count(*)::int,
       'historico'
from public.alunos_pagamentos_tecace p
where not exists (select 1 from public.tecace_importacoes)
group by p.unidade, (p.importado_em at time zone 'America/Sao_Paulo')::date;

-- Conferência (esperado: tudo true)
select 'tabela criada' as item, (to_regclass('public.tecace_importacoes') is not null)::text as resultado
union all select 'proteção ligada', (select relrowsecurity from pg_class where oid = 'public.tecace_importacoes'::regclass)::text
union all select 'regras (esperado 2)', (select count(*) from pg_policies where tablename = 'tecace_importacoes')::text
union all select 'linhas do passado', (select count(*) from public.tecace_importacoes where origem = 'historico')::text
union all select 'unidades com registro', (select count(distinct unidade) from public.tecace_importacoes)::text;
