-- ============================================================
-- TECACE × CATÁLOGO — PASSO 4 · PRE VENDA LOTE 1 (decisão do dono, 11/12/2026: "é Plus")
-- Liga o nome PRE VENDA LOTE 1 do Tecace ao item PLUS do catálogo. Só acrescenta uma linha na ligação.
-- Pode rodar de novo sem estragar.
-- ============================================================
insert into public.tecace_catalogo (nome_tecace, catalogo_id, ignorar, atualizado_por)
select 'PRE VENDA LOTE 1',
       (select c.id from public.catalogo c where upper(trim(c.nome)) = 'PLUS' order by c.ativo desc nulls last, c.id desc limit 1),
       false,
       'Ligação (dono, 11/12/2026)'
on conflict do nothing;

-- Conferência: tem que mostrar PRE VENDA LOTE 1 -> PLUS e sem_ligacao caindo de 18 para 17
select t.nome_tecace, c.nome as item,
       (select count(*) from public.tecace_nomes_pagamentos() n
         where not exists (select 1 from public.tecace_catalogo x where upper(trim(x.nome_tecace)) = upper(trim(n.nome)))) as sem_ligacao
from public.tecace_catalogo t join public.catalogo c on c.id = t.catalogo_id
where t.nome_tecace = 'PRE VENDA LOTE 1';
