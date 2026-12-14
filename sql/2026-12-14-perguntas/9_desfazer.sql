-- =====================================================================
-- DESFAZER a aba Perguntas. ATENÇÃO: apaga o caderno e tudo que foi ensinado. Vendas e metas não são tocadas.
-- O site continua funcionando: a aba responde e avisa que não está guardando.
-- Para desfazer SÓ as metas (passo 2), rode apenas o primeiro comando.
-- =====================================================================
alter policy metas_ver on public.metas_unidades using ((select public.seg_papel()) is not null);

drop function if exists public.perguntas_gravar(text, text, boolean, text, text, bigint);
drop function if exists public.perguntas_votar(bigint, text, text);
drop table if exists public.perguntas_feitas;
drop table if exists public.perguntas_ensino;
drop function if exists public.perguntas_antes_de_gravar();
drop function if exists public.perguntas_esconder(text);
delete from public.permissoes_padrao where codigo in ('014', '015');
notify pgrst, 'reload schema';
