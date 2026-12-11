-- ============================================================
-- TECACE × CATÁLOGO — PASSO 1 (decisões do dono 1-A, 3-A, 5-A, 10/12/2026)
-- Tabela de ligação: "nome no Tecace" → item do NOSSO catálogo, ou "Não é venda" (ignorar).
-- Usada pela etiqueta do Histórico, pela ficha do aluno e pela lista "pago no Tecace sem venda".
-- NÃO mexe em vendas, catálogo, comissão nem nos pagamentos importados. Só cria a tabela nova,
-- a consulta dos nomes do Tecace e preenche a ligação com as respostas do dono.
-- Quem lê: todo funcionário. Quem grava: só o Admin (como o catálogo).
-- Desfazer: 9_desfazer.sql
-- ============================================================

create table if not exists public.tecace_catalogo (
    id             bigint generated always as identity primary key,
    nome_tecace    text not null,
    catalogo_id    bigint references public.catalogo (id) on delete set null,
    ignorar        boolean not null default false,
    atualizado_por text,
    atualizado_em  timestamptz not null default now(),
    constraint tecace_catalogo_item_ou_ignorar check (not (ignorar and catalogo_id is not null))
);

-- O mesmo nome do Tecace só tem UMA ligação (sem diferenciar maiúsculas e espaços)
create unique index if not exists tecace_catalogo_nome_unico on public.tecace_catalogo (upper(trim(nome_tecace)));

alter table public.tecace_catalogo enable row level security;

drop policy if exists tecace_catalogo_ver on public.tecace_catalogo;
create policy tecace_catalogo_ver on public.tecace_catalogo
    for select to authenticated using ((select public.seg_papel()) is not null);

drop policy if exists tecace_catalogo_criar on public.tecace_catalogo;
create policy tecace_catalogo_criar on public.tecace_catalogo
    for insert to authenticated with check ((select public.seg_papel()) = 'ADMIN');

drop policy if exists tecace_catalogo_editar on public.tecace_catalogo;
create policy tecace_catalogo_editar on public.tecace_catalogo
    for update to authenticated
    using ((select public.seg_papel()) = 'ADMIN')
    with check ((select public.seg_papel()) = 'ADMIN');

drop policy if exists tecace_catalogo_apagar on public.tecace_catalogo;
create policy tecace_catalogo_apagar on public.tecace_catalogo
    for delete to authenticated using ((select public.seg_papel()) = 'ADMIN');

-- Nomes que já vieram do Tecace, com quantos pagamentos (a aba Catálogo → Tecace mostra os sem ligação).
-- security invoker: quem chama só enxerga o que a regra da tabela de pagamentos já deixa ver.
create or replace function public.tecace_nomes_pagamentos()
returns table (nome text, qtd bigint, ultima date, max_parcelas integer, valor_medio numeric)
language sql stable security invoker set search_path = public as $$
    select p.plano, count(*), max(p.data)::date, max(p.parcelas)::integer, round(avg(p.valor_pago)::numeric, 2)
    from public.alunos_pagamentos_tecace p
    where p.plano is not null and trim(p.plano) <> ''
    group by p.plano
$$;
grant execute on function public.tecace_nomes_pagamentos() to authenticated;

-- Ligação inicial, com as respostas do dono (10/12/2026). O item é achado pelo NOME ATIVO no catálogo.
with ligacoes(nome_tecace, item, ignorar) as (values
    ('PLUS SLIM', 'PLUS', false),
    ('MENSALIDADE PLUS', 'PLUS', false),
    ('PLUS PATRÃO', 'PLUS PATRÃO', false),
    ('MENSALIDADE PLUS PATRÃO 2027', 'PLUS PATRÃO', false),
    ('MENSALIDADE FIT', 'FIT', false),
    ('MENSALIDADE FIT PATRÃO 2027', 'FIT PATRÃO', false),
    ('SSP SLIN 2027', 'SSP', false),
    ('3º IDADE SLIM 2027', 'MELHOR IDADE', false),
    ('MENSALIDADE 3ª IDADE SLIM', 'MELHOR IDADE', false),
    ('MENSALIDADE PREFEITURA 2027', 'PREFEITURA BH', false),
    ('# PROMO| CAMPANHA 1200 - 139,90', 'PROMO 1200', false),
    ('7 DIAS SLIM 2027', 'FÉRIAS 7 DIAS', false),
    ('15 DIAS SLIM 2027', 'FÉRIAS 15 DIAS', false),
    ('PERSONAL CLASS | CLASS | 8 CRÉDITOS RECORRENTE', 'PERSONAL CLASS', false),
    ('PERSONAL CLASS | CLASS | 12 CRÉDITOS RECORRENTE', 'PERSONAL CLASS', false),
    ('PERSONAL CLASS | CLASS | 20 CRÉDITOS', 'PERSONAL CLASS', false),
    ('PERSONAL CLASS | CLASS | 30 CRÉDITOS', 'PERSONAL CLASS', false),
    ('NUTRI', 'PRATIQUE NUTRI', false),
    ('NUTRI GYMPASS', 'NUTRI GYMPASS', false),
    ('MED', 'PRATIQUE MED', false),
    ('MED + NUTRI', 'PRATIQUE MED + NUTRI', false),
    ('GARRAFA', 'GARRAFA SLIM', false),
    ('TOALHA', 'TOALHA SAVER', false),
    ('GALÃO', 'GALÃO 2L', false),
    ('CREATINA', 'FORCE CREATINA', false),
    ('DRY BELLY', 'DRY BELLY', false),
    ('RETENTION', 'RETENTION', false),
    ('WHEY BAUNILHA DOSE ÚNICA 40G', 'WHEY BAUNILHA DOSE ÚNICA 40G', false),
    ('WHEY COOKIES DOSE ÚNICA 40G', 'WHEY COOKIES DOSE ÚNICA 40G', false),
    ('WHEY IOGURTE DE MORANGO DOSE ÚNICA 40G', 'WHEY IOGURTE DE MORANGO DOSE ÚNICA 40G', false),
    ('ENERGY LIMÃO DOSE ÚNICA 20G', 'ENERGY LIMÃO DOSE ÚNICA 20G', false),
    ('DIÁRIA SLIM', 'DIÁRIA', false),
    ('DIÁRIA SLIM 2027', 'DIÁRIA', false),
    ('SUPER BIO - AVULSA', 'REAVALIAÇÃO', false),
    -- 'ENERGY' (sem sabor) NÃO entra aqui: o Tecace grava qualquer Energy assim; sem ligação ele bate
    -- pela palavra ENERGY com a venda de qualquer sabor (correção de 11/12/2026, caso da venda de ENERGY LARANJA)
    ('INSTITUTO', null, true),
    ('APOSTILA', null, true),
    ('CLASS TESTE', null, true)
)
insert into public.tecace_catalogo (nome_tecace, catalogo_id, ignorar, atualizado_por)
select l.nome_tecace,
       (select c.id from public.catalogo c where upper(trim(c.nome)) = upper(trim(l.item))
        order by c.ativo desc nulls last, c.id desc limit 1),
       l.ignorar,
       'Ligação inicial (dono, 10/12/2026)'
from ligacoes l
on conflict do nothing;

-- Conferência: quantas ligações, quantas "não é venda" e se algum item não foi achado no catálogo (deve ser 0)
select (select count(*) from public.tecace_catalogo) as ligacoes,
       (select count(*) from public.tecace_catalogo where ignorar) as nao_e_venda,
       (select count(*) from public.tecace_catalogo where not ignorar and catalogo_id is null) as item_nao_achado,
       (select count(*) from public.tecace_nomes_pagamentos()) as nomes_no_tecace;
