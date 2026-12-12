-- ============================================================
-- TECACE × CATÁLOGO — PASSO 2 (decisões do dono, 11/12/2026)
-- Liga os nomes grandes do Tecace aos itens do nosso catálogo. NÃO mexe em vendas, comissão,
-- catálogo nem nos pagamentos importados: só acrescenta linhas na tabela de ligação.
--   PRIME / PREMIUM         -> PLUS          (PLUS PRIME PATRÃO -> PLUS PATRÃO)
--   MELHOR IDADE / 3ª IDADE -> MELHOR IDADE
--   SSP (todas as mensalidades) -> SSP
--   PREFEITURA 2027         -> PREFEITURA BH
--   PILATES 2X / 3X / fixo  -> PILATES
-- Pode rodar de novo sem estragar (nome já ligado não é mexido).
-- ============================================================

-- Cópia da tabela de ligação (é pequena)
create table if not exists public.tecace_catalogo_backup_20261211 as select * from public.tecace_catalogo;
alter table public.tecace_catalogo_backup_20261211 enable row level security;

with ligacoes(nome_tecace, item) as (values
    ('PLUS PRIME', 'PLUS'),
    ('PLUS PREMIUM', 'PLUS'),
    ('PLUS PRIME PATRÃO', 'PLUS PATRÃO'),
    ('MELHOR IDADE - 2027 -', 'MELHOR IDADE'),
    ('3ª IDADE PREMIUM 189,90', 'MELHOR IDADE'),
    ('MENSALIDADE SSP - 2027', 'SSP'),
    ('MENSALIDADE SSP - UNID PREMIUM 189,90', 'SSP'),
    ('MENSALIDADE SSP SLIM', 'SSP'),
    ('SSP', 'SSP'),
    ('MENSALIDADE PREFEITURA - 2027', 'PREFEITURA BH'),
    ('PILATES 2X', 'PILATES'),
    ('PILATES 2X SEMANA FIXO', 'PILATES'),
    ('PILATES 3X', 'PILATES'),
    -- Os outros nomes "premium/slim" (dono, 11/12/2026: "pode incluir os outros")
    ('FIT MG PREMIUM 2027', 'FIT'),
    ('DIÁRIA PREMIUM 189,90', 'DIÁRIA'),
    ('7 DIAS PREMIUM 189,90', 'FÉRIAS 7 DIAS'),
    ('15 DIAS PREMIUM 189,90', 'FÉRIAS 15 DIAS'),
    ('MENSAL PREMIUM', 'PLUS'),
    ('MENSAL SLIM 2027', 'PLUS')
)
insert into public.tecace_catalogo (nome_tecace, catalogo_id, ignorar, atualizado_por)
select l.nome_tecace,
       (select c.id from public.catalogo c where upper(trim(c.nome)) = upper(trim(l.item))
        order by c.ativo desc nulls last, c.id desc limit 1),
       false,
       'Ligação (dono, 11/12/2026)'
from ligacoes l
on conflict do nothing;

-- Conferência: item_nao_achado tem que ser 0; sem_ligacao deve cair de 37 para 18 e ligacoes subir de 37 para 56
select (select count(*) from public.tecace_catalogo) as ligacoes,
       (select count(*) from public.tecace_catalogo where not ignorar and catalogo_id is null) as item_nao_achado,
       (select count(*) from public.tecace_nomes_pagamentos() n
         where not exists (select 1 from public.tecace_catalogo t where upper(trim(t.nome_tecace)) = upper(trim(n.nome)))) as sem_ligacao;
