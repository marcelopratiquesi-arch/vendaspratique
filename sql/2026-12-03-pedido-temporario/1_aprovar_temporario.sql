-- Aprovar um PEDIDO DE ACESSO como líder temporário (03/12/2026).
-- Só cria uma função. Não muda nem apaga nenhum dado ao rodar.
-- Ela libera o prazo (pela mesma função da aba Temporários, que confere quem pode: Admin, ou Mentor nas unidades
-- dele) e fecha o pedido. Se uma das duas coisas falhar, nenhuma é gravada.
create or replace function public.acesso_aprovar_temporario(p_id bigint, p_prazo text, p_data date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.acesso_solicitacoes;
  r jsonb;
  v_nome_q text := public.acesso_nome_de(public.acesso_email());
begin
  select * into s from public.acesso_solicitacoes where id = p_id for update;
  if not found or s.status <> 'AGUARDANDO_APROVACAO' then raise exception 'Pedido não encontrado ou já decidido.'; end if;
  if s.papel <> 'LIDER' then raise exception 'Só pedido de Líder ou Aspira pode virar líder temporário.'; end if;
  r := public.acesso_temp_liberar(s.email, s.nome, s.telefone, 'LIDER', s.unidades, p_prazo, p_data,
                                  'Pedido de acesso aprovado como temporário');
  update public.acesso_solicitacoes
     set status = 'APROVADO', decidido_por = v_nome_q, decidido_em = now(),
         alteracoes = jsonb_build_object('temporario', true, 'vale_ate', r ->> 'vale_ate')
   where id = p_id;
  return r;
end;
$$;
revoke execute on function public.acesso_aprovar_temporario(bigint, text, date) from public, anon;
grant execute on function public.acesso_aprovar_temporario(bigint, text, date) to authenticated;
notify pgrst, 'reload schema';

-- Conferência: esperado 1
select count(*) as funcao_criada from pg_proc where proname = 'acesso_aprovar_temporario';
