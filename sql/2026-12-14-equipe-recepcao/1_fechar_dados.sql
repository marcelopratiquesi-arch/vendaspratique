-- =====================================================================
-- DADOS DA EQUIPE FECHADOS PARA A RECEPÇÃO · PASSO 1 (14/12/2026, decisões do dono 2-A, 3-A e 5-A)
-- RODAR SÓ DEPOIS DE PUBLICAR O SITE (senão a Recepção fica sem a lista de consultores na Nova Venda).
--   1. A Recepção deixa de ler CPF, telefone e conta do Inter da equipe. Recebe só o básico, pela consulta equipe_basica.
--   2. A Recepção deixa de ler os pagamentos de comissão aprovados.
--   3. A consulta interna que acha o CPF pelo nome deixa de responder para logins (só os gatilhos do banco usam).
--   4. Comunicados: consulta com o nome de quem recebeu (antes aparecia o e-mail).
-- Nenhum cadastro, venda ou pagamento muda. Líder, Mentor e Admin continuam vendo tudo. Desfazer: 9_desfazer.sql
-- =====================================================================
create table if not exists public.seg_backup_equipe_recepcao_20261214 as
  select tablename, policyname, cmd, qual, now() as copiado_em from pg_policies
  where schemaname = 'public' and policyname in ('seg_colab_ver', 'comissoes_pagamentos_ver');
alter table public.seg_backup_equipe_recepcao_20261214 enable row level security;

create or replace function public.equipe_basica()
returns table (id integer, nome text, role text, unidade text, ativo boolean, turno text, desligado_em date, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.role, c.unidade, c.ativo, c.turno, c.desligado_em, c.created_at
  from public.colaboradores c
  where (select public.seg_papel()) is not null
    and ((select public.seg_eh_global()) or public.seg_normalizar(c.unidade) = any ((select public.seg_minhas_unidades())::text[]))
$$;
revoke all on function public.equipe_basica() from public, anon;
grant execute on function public.equipe_basica() to authenticated;

-- Cadastro completo: todos menos a Recepção (a não ser que o Admin libere a aba Equipe, 802)
alter policy seg_colab_ver on public.colaboradores using (
  (select public.seg_papel()) is not null
  and ((select public.seg_papel()) <> 'RECEPCAO' or (select public.seg_pode('802')))
  and ((select public.seg_eh_global())
       or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
       or lower(trim(coalesce(email, ''))) = lower(trim(coalesce((select auth.jwt() ->> 'email'), '')))));

-- Pagamentos aprovados: todos menos a Recepção (a não ser que o Admin libere a aba Comissões, 402)
alter policy comissoes_pagamentos_ver on public.comissoes_pagamentos using (
  (select public.seg_papel()) is not null
  and ((select public.seg_papel()) <> 'RECEPCAO' or (select public.seg_pode('402')))
  and public.seg_ve_unidade(unidade));

-- Só os gatilhos (que rodam como dono do banco) usam esta consulta
revoke execute on function public.equipe_cpf_do_nome(text, text) from public, anon, authenticated;

create or replace function public.comunicado_nomes(p_comunicado text)
returns table (email text, nome text, unidade text)
language sql stable security definer set search_path = public as $$
  select distinct u.email::text, u.nome::text, u.unidade::text
  from public.comunicado_inbox i join public.usuarios_sistema u on lower(trim(u.email)) = lower(trim(i.email_usuario))
  where (select public.seg_pode('901')) and i.comunicado_id::text = p_comunicado
$$;
revoke all on function public.comunicado_nomes(text) from public, anon;
grant execute on function public.comunicado_nomes(text) to authenticated;
notify pgrst, 'reload schema';

-- Conferência (MANDE ESTE RESULTADO): 2, 2, 2, false, e os totais (não mudam)
select 'cópia das regras (2)' as item, count(*)::text as valor from public.seg_backup_equipe_recepcao_20261214
union all select 'regras novas (2)', count(*)::text from pg_policies where policyname in ('seg_colab_ver', 'comissoes_pagamentos_ver') and qual like '%RECEPCAO%'
union all select 'consultas novas (2)', count(*)::text from pg_proc where proname in ('equipe_basica', 'comunicado_nomes')
union all select 'login acha CPF pelo nome (false)', has_function_privilege('authenticated', 'public.equipe_cpf_do_nome(text,text)', 'execute')::text
union all select 'pessoas na Equipe', count(*)::text from public.colaboradores
union all select 'pagamentos guardados', count(*)::text from public.comissoes_pagamentos;
