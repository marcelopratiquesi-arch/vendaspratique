-- ============================================================
-- TECACE × CATÁLOGO — PASSO 3 · SPINNING (decisão do dono, 11/12/2026)
-- O catálogo tem SPINNING 2X, SPINNING 3X e SPINNING 5X (cadastrados pelo dono).
-- Liga SPINNING 2X e SPINNING 3X do Tecace aos itens de mesmo nome (o 5X ainda não apareceu no Tecace).
-- Só acrescenta linhas na ligação. Pode rodar de novo sem estragar.
-- ============================================================
with ligacoes(nome_tecace, item) as (values
    ('SPINNING 2X', 'SPINNING 2X'),
    ('SPINNING 3X', 'SPINNING 3X')
)
insert into public.tecace_catalogo (nome_tecace, catalogo_id, ignorar, atualizado_por)
select l.nome_tecace,
       (select c.id from public.catalogo c where upper(trim(c.nome)) = upper(trim(l.item))
        order by c.ativo desc nulls last, c.id desc limit 1),
       false,
       'Ligação (dono, 11/12/2026)'
from ligacoes l
where exists (select 1 from public.catalogo c where upper(trim(c.nome)) = upper(trim(l.item)))
on conflict do nothing;

-- Conferência: tem que dar 2 (SPINNING 2X -> SPINNING 2X e SPINNING 3X -> SPINNING 3X)
select t.nome_tecace, c.nome as item
from public.tecace_catalogo t join public.catalogo c on c.id = t.catalogo_id
where upper(t.nome_tecace) like 'SPINNING%'
order by t.nome_tecace;
