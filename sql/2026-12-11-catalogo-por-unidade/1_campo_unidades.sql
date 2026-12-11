-- =====================================================================
-- CATÁLOGO POR UNIDADE · PASSO 1 · CAMPO + PRIMEIRAS RESTRIÇÕES (11/12/2026, decisão do dono)
-- Cria catalogo.unidades_permitidas (lista de nomes de unidade). VAZIO/NULO = o item vale para TODAS (o padrão).
-- Só a Nova Venda esconde o item das outras unidades. Nenhuma venda, comissão ou valor muda.
--   BIKE                       -> só GUTIERREZ (as 17 vendas de hoje são todas lá)
--   PILATES e SINGLE BODY      -> só SANTO AGOSTINHO (nenhuma venda ainda)
--   PERSONAL CLASS             -> NÃO restringido (já vendeu em SANTA INES 2, ELDORADO e GUTIERREZ)
-- Rode o passo 0 antes. Pode rodar de novo sem estragar.
-- =====================================================================
alter table public.catalogo add column if not exists unidades_permitidas text[];

update public.catalogo set unidades_permitidas = array['GUTIERREZ']        where upper(trim(nome)) = 'BIKE';
update public.catalogo set unidades_permitidas = array['SANTO AGOSTINHO']  where upper(trim(nome)) in ('PILATES', 'SINGLE BODY');

-- Conferência: tem que mostrar BIKE = {GUTIERREZ}, PILATES e SINGLE BODY = {"SANTO AGOSTINHO"}, o resto nulo
select nome, tipo, ativo, unidades_permitidas
from public.catalogo
where unidades_permitidas is not null
order by nome;
