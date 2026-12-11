-- DESFAZER · CATÁLOGO POR UNIDADE: volta o catálogo a valer para todas as unidades.
-- (O site novo funciona sem o campo; se quiser, apague a coluna.)
alter table public.catalogo drop column if exists unidades_permitidas;
