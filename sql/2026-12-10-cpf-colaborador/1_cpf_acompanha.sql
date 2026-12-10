-- =====================================================================
-- CPF DO COLABORADOR ACOMPANHA AS VENDAS · PASSO 1 (10/12/2026, decisão do dono 1-A, 2-A, 3-A)
-- "Onde tem CPF, tudo acompanha."
-- MEXE EM DADOS, mas SÓ no CPF de quem vendeu (vendas.vendedor_cpf) e no CPF guardado no
-- registro do pagamento aprovado (comissoes_pagamentos.por_pessoa). Valor, comissão, data,
-- vendedor, conferência e totais NÃO mudam. Rodar depois do passo 0.
--
--   1. Regra nova (gatilho na Equipe): trocou o CPF de um colaborador, as vendas com o CPF
--      antigo e os pagamentos aprovados passam para o CPF novo, sozinhos, de qualquer tela.
--      CPF preenchido pela 1ª vez: as vendas sem CPF com o nome dele ganham o CPF.
--      Se OUTRO cadastro da Equipe ainda tem o CPF antigo, não mexe (não dá para saber de quem é).
--   2. Consulta equipe_vendas_do_cpf: a janela da Equipe usa para avisar "X vendas vão junto".
--   3. Acerto de hoje: vendas e pagamentos com CPF que não é de ninguém da Equipe passam para o
--      CPF da pessoa de mesmo nome (hoje: Rubens, Gutierrez, 24 vendas + pagamento de nov).
-- A trava do pagamento já deixa mudar só o vendedor_cpf (não mexe em dinheiro).
-- =====================================================================

-- 1. Regra nova ---------------------------------------------------------
create or replace function public.equipe_cpf_acompanha()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_old text := case when tg_op = 'UPDATE' then regexp_replace(coalesce(old.cpf, ''), '\D', '', 'g') else '' end;
  v_new text := regexp_replace(coalesce(new.cpf, ''), '\D', '', 'g');
begin
  if v_old = v_new then return new; end if;
  if length(v_new) <> 11 then return new; end if;  -- CPF apagado ou incompleto: não mexe em nada

  if length(v_old) = 11 then
    -- Outro cadastro da Equipe ainda com o CPF antigo: não dá para saber de quem são as vendas
    if exists (select 1 from public.colaboradores c
                where c.id <> new.id and regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = v_old) then
      return new;
    end if;
    update public.vendas set vendedor_cpf = v_new where vendedor_cpf = v_old;
    update public.comissoes_pagamentos p
       set por_pessoa = (select jsonb_agg(case when x.e ->> 'cpf' = v_old then jsonb_set(x.e, '{cpf}', to_jsonb(v_new)) else x.e end order by x.ord)
                           from jsonb_array_elements(p.por_pessoa) with ordinality as x(e, ord))
     where jsonb_typeof(p.por_pessoa) = 'array'
       and p.por_pessoa @> jsonb_build_array(jsonb_build_object('cpf', v_old));
  else
    -- CPF preenchido agora: vendas sem CPF com o nome dele ganham o CPF (mesma regra de sempre)
    update public.vendas v
       set vendedor_cpf = public.equipe_cpf_do_nome(v.vendedor, v.unidade)
     where v.vendedor_cpf is null
       and public.equipe_nome_chave(v.vendedor) = public.equipe_nome_chave(new.nome)
       and public.equipe_cpf_do_nome(v.vendedor, v.unidade) is not null;
  end if;
  return new;
end;
$$;

drop trigger if exists equipe_cpf_acompanha_gatilho on public.colaboradores;
create trigger equipe_cpf_acompanha_gatilho
  after insert or update of cpf on public.colaboradores
  for each row execute function public.equipe_cpf_acompanha();

-- 2. Consulta para a janela da Equipe (só a contagem, só para funcionários) --------
create or replace function public.equipe_vendas_do_cpf(p_cpf text)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $$
  select case when public.seg_papel() is null then 0
              else (select count(*)::int from public.vendas
                     where vendedor_cpf = regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g')) end;
$$;
revoke all on function public.equipe_vendas_do_cpf(text) from public, anon;
grant execute on function public.equipe_vendas_do_cpf(text) to authenticated;

-- 3. Acerto de hoje -----------------------------------------------------
update public.vendas v
   set vendedor_cpf = public.equipe_cpf_do_nome(v.vendedor, v.unidade)
 where length(coalesce(v.vendedor_cpf, '')) = 11
   and not exists (select 1 from public.colaboradores c
                    where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = v.vendedor_cpf)
   and public.equipe_cpf_do_nome(v.vendedor, v.unidade) is not null;

update public.comissoes_pagamentos p
   set por_pessoa = (select jsonb_agg(
                       case when length(coalesce(x.e ->> 'cpf', '')) = 11
                             and not exists (select 1 from public.colaboradores c
                                              where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = x.e ->> 'cpf')
                             and public.equipe_cpf_do_nome(x.e ->> 'nome', p.unidade) is not null
                            then jsonb_set(x.e, '{cpf}', to_jsonb(public.equipe_cpf_do_nome(x.e ->> 'nome', p.unidade)))
                            else x.e end order by x.ord)
                       from jsonb_array_elements(p.por_pessoa) with ordinality as x(e, ord))
 where jsonb_typeof(p.por_pessoa) = 'array'
   and jsonb_array_length(p.por_pessoa) > 0
   and exists (select 1 from jsonb_array_elements(p.por_pessoa) e
                where length(coalesce(e ->> 'cpf', '')) = 11
                  and not exists (select 1 from public.colaboradores c
                                   where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = e ->> 'cpf'));

-- Resultado (tem que dar: gatilho 1, consulta 1, vendas_com_cpf_antigo 0, pagamentos_com_cpf_antigo 0)
select
  (select count(*) from pg_trigger where tgname = 'equipe_cpf_acompanha_gatilho') as gatilho,
  (select count(*) from pg_proc where proname = 'equipe_vendas_do_cpf')            as consulta,
  (select count(*) from public.vendas v
    where length(coalesce(v.vendedor_cpf, '')) = 11
      and not exists (select 1 from public.colaboradores c
                       where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = v.vendedor_cpf)) as vendas_com_cpf_antigo,
  (select count(*) from public.comissoes_pagamentos p, jsonb_array_elements(case when jsonb_typeof(p.por_pessoa) = 'array' then p.por_pessoa else '[]'::jsonb end) e
    where length(coalesce(e ->> 'cpf', '')) = 11
      and not exists (select 1 from public.colaboradores c
                       where regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = e ->> 'cpf')) as pagamentos_com_cpf_antigo;
