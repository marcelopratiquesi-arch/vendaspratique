-- =====================================================================
-- PLANO DO TECACE · PASSO 2: ESTORNO (decisão 2-A do dono, 10/12/2026)
-- Quando uma planilha nova do Faturamento traz um pagamento que já está guardado, mas agora com outra
-- situação (ex.: ESTORNADO, CANCELADO), a situação guardada é trocada e o pagamento deixa de contar
-- (não conta como plano pago nem como "pagou = ativo").
-- Mexe SÓ na tabela alunos_pagamentos_tecace (criada no passo 1). Não mexe em vendas, comissão nem metas.
-- Pode rodar mais de uma vez. Como rodar: Supabase → SQL Editor → colar tudo → Run.
-- =====================================================================

-- Quando a situação foi trocada (vazio = nunca trocou)
alter table public.alunos_pagamentos_tecace add column if not exists status_atualizado_em timestamptz;

-- Troca a situação dos pagamentos que já estão guardados.
-- p_linhas = lista de { cpf, data, plano, parcela, valor_pago, status }.
-- Regras: só nas unidades da pessoa (Admin todas; Mentor as dele; Líder a dele);
--         "PAGO" nunca desfaz um estorno/cancelamento/devolução/chargeback já guardado.
-- Devolve quantos pagamentos tiveram a situação trocada.
create or replace function public.pag_tecace_atualizar_status(p_linhas jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd integer := 0;
begin
  if (select public.seg_papel()) is null then
    raise exception 'Sem acesso';
  end if;

  with novas as (
    select
      x->>'cpf' as cpf,
      (x->>'data')::date as data,
      x->>'plano' as plano,
      nullif(x->>'parcela', '')::int as parcela,
      nullif(x->>'valor_pago', '')::numeric(12,2) as valor_pago,
      upper(trim(coalesce(x->>'status', ''))) as status
    from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) as x
    where coalesce(x->>'cpf', '') <> '' and coalesce(x->>'data', '') <> '' and coalesce(x->>'status', '') <> ''
  ),
  trocados as (
    update public.alunos_pagamentos_tecace t
       set status = n.status,
           status_atualizado_em = now()
      from novas n
     where t.cpf = n.cpf
       and t.data = n.data
       and t.plano = n.plano
       and t.parcela is not distinct from n.parcela
       and t.valor_pago is not distinct from n.valor_pago
       and upper(trim(t.status)) <> n.status
       -- PAGO não desfaz estorno já guardado
       and not (n.status = 'PAGO' and upper(t.status) ~ '(ESTORN|CANCEL|DEVOLV|CHARGEBACK)')
       and (
         (select public.seg_eh_global())
         or public.seg_normalizar(t.unidade) = any ((select public.seg_minhas_unidades())::text[])
       )
    returning 1
  )
  select count(*) into v_qtd from trocados;

  return v_qtd;
end;
$$;

revoke all on function public.pag_tecace_atualizar_status(jsonb) from public, anon;
grant execute on function public.pag_tecace_atualizar_status(jsonb) to authenticated;

-- Conferência (esperado: tudo true)
select 'campo status_atualizado_em' as item,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'alunos_pagamentos_tecace'
                  and column_name = 'status_atualizado_em')::text as resultado
union all select 'função criada',
       exists (select 1 from pg_proc where proname = 'pag_tecace_atualizar_status')::text
union all select 'pagamentos guardados (só contagem)',
       (select count(*) from public.alunos_pagamentos_tecace)::text;
