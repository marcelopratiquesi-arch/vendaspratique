-- =====================================================================
-- TECACE · "NÃO É VENDA" · PASSO 1 (11/12/2026, decisão do dono 4-A)
-- Cria UMA tabela nova. NÃO mexe em vendas, valor, comissão nem nos pagamentos do Tecace.
-- Pagamento do Tecace marcado aqui (ex.: diária cortesia) sai para sempre das listas "pago no Tecace sem venda".
-- Motivo obrigatório. Só se acrescenta: sem regra de alterar nem de apagar.
-- Ver: funcionário nas unidades dele (Admin todas). Marcar: quem pode conferir (permissão 405) nas unidades dele.
-- Desfazer: 9_desfazer.sql
-- =====================================================================
create table if not exists public.tecace_pagamentos_ignorados (
  pagamento_id bigint primary key references public.alunos_pagamentos_tecace (id) on delete cascade,
  unidade text not null,
  motivo text not null check (trim(motivo) <> ''),
  marcado_por text,
  marcado_email text default (auth.jwt() ->> 'email'),
  criado_em timestamptz not null default now()
);

alter table public.tecace_pagamentos_ignorados enable row level security;

drop policy if exists tecace_ignorados_ver on public.tecace_pagamentos_ignorados;
create policy tecace_ignorados_ver on public.tecace_pagamentos_ignorados for select to authenticated
  using ((select public.seg_eh_global()) or unidade = any ((select public.seg_minhas_unidades())::text[]));

drop policy if exists tecace_ignorados_criar on public.tecace_pagamentos_ignorados;
create policy tecace_ignorados_criar on public.tecace_pagamentos_ignorados for insert to authenticated
  with check (
    ((select public.seg_eh_global()) or unidade = any ((select public.seg_minhas_unidades())::text[]))
    and (select public.seg_pode('405'))
  );

-- Conferência: tem que dar tabela = 1, regras = 2, protecao = true
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'tecace_pagamentos_ignorados') as tabela,
  (select count(*) from pg_policies where tablename = 'tecace_pagamentos_ignorados') as regras,
  (select relrowsecurity from pg_class where relname = 'tecace_pagamentos_ignorados') as protecao;
