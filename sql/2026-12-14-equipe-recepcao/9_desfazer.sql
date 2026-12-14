-- DESFAZER (volta como era antes de 14/12/2026). Nenhum dado é apagado.
alter policy seg_colab_ver on public.colaboradores using (
  (select public.seg_papel()) is not null
  and ((select public.seg_eh_global())
       or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
       or lower(trim(coalesce(email, ''))) = lower(trim(coalesce((select auth.jwt() ->> 'email'), '')))));
alter policy comissoes_pagamentos_ver on public.comissoes_pagamentos using (
  (select public.seg_papel()) is not null and public.seg_ve_unidade(unidade));
grant execute on function public.equipe_cpf_do_nome(text, text) to authenticated;
drop function if exists public.equipe_basica();
drop function if exists public.comunicado_nomes(text);
notify pgrst, 'reload schema';
select policyname, qual like '%RECEPCAO%' as ainda_fechado from pg_policies where policyname in ('seg_colab_ver', 'comissoes_pagamentos_ver');
