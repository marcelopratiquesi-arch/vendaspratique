-- =====================================================================
-- PLANO DO TECACE (decisões do dono, 10/12/2026)
-- Cria UMA tabela nova com os pagamentos da planilha "Faturamento" do Tecace, importada pelo
-- Smart Paste de Alunos. NÃO mexe em vendas, comissão, metas nem em nenhuma tabela que já existe.
-- O valor pago é dinheiro do aluno (não é comissão): fica só para consulta.
-- Pode rodar mais de uma vez. Como rodar: Supabase → SQL Editor → colar tudo → Run.
-- =====================================================================

create table if not exists public.alunos_pagamentos_tecace (
  id bigint generated always as identity primary key,
  cpf text not null,                 -- só números (mesma chave do cadastro do aluno)
  matricula text,
  nome text,
  unidade text not null,             -- unidade do NOSSO sistema (a da importação)
  unidade_tecace text,               -- como veio na planilha ("00028 - SANTA INES 2")
  data date not null,                -- data do pagamento
  hora text not null default '',     -- "13:08"
  status text not null default 'PAGO',
  plano text not null,               -- "PLUS SLIM", "NUTRI"...
  parcela int,
  parcelas int,
  valor_pago numeric(12,2),
  forma text,                        -- PIX / CARTAO DE CREDITO (o número do cartão NUNCA é guardado)
  importado_em timestamptz not null default now(),
  importado_por text default lower(auth.jwt() ->> 'email')
);

-- Importar a mesma planilha duas vezes não repete o pagamento. A hora fica de fora da trava:
-- colando do Excel ou escolhendo o arquivo, a hora pode vir diferente (revisão 360 de 10/12/2026).
create unique index if not exists alunos_pagamentos_tecace_unico
  on public.alunos_pagamentos_tecace (cpf, data, plano, parcela, valor_pago);
create index if not exists alunos_pagamentos_tecace_cpf_idx on public.alunos_pagamentos_tecace (cpf);
create index if not exists alunos_pagamentos_tecace_unidade_idx on public.alunos_pagamentos_tecace (unidade, data);

alter table public.alunos_pagamentos_tecace enable row level security;

-- Ver: qualquer funcionário logado (decisão 4-B: todos veem; a ficha do aluno é da rede inteira)
drop policy if exists pag_tecace_ver on public.alunos_pagamentos_tecace;
create policy pag_tecace_ver on public.alunos_pagamentos_tecace for select to authenticated
  using ((select public.seg_papel()) is not null);

-- Gravar: só nas unidades da pessoa (Admin todas; Mentor as dele; Líder a dele)
drop policy if exists pag_tecace_criar on public.alunos_pagamentos_tecace;
create policy pag_tecace_criar on public.alunos_pagamentos_tecace for insert to authenticated
  with check (
    (select public.seg_papel()) is not null
    and (
      (select public.seg_eh_global())
      or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
    )
  );
-- Sem regra de alterar nem de apagar: o histórico fica como veio do Tecace.

grant select, insert on public.alunos_pagamentos_tecace to authenticated;

-- Conferência (esperado: tudo true e 0 linhas)
select 'tabela criada' as item, (to_regclass('public.alunos_pagamentos_tecace') is not null)::text as resultado
union all select 'proteção ligada', (select relrowsecurity from pg_class where oid = 'public.alunos_pagamentos_tecace'::regclass)::text
union all select 'regras (esperado 2)', (select count(*) from pg_policies where tablename = 'alunos_pagamentos_tecace')::text
union all select 'trava de repetidos', exists (select 1 from pg_indexes where indexname = 'alunos_pagamentos_tecace_unico')::text
union all select 'linhas na tabela', (select count(*) from public.alunos_pagamentos_tecace)::text;
