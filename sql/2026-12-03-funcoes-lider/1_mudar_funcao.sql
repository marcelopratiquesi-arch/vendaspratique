-- =====================================================================
-- ETAPA 2 DA GESTÃO DOS LÍDERES (03/12/2026, decisão do dono): MUDAR A FUNÇÃO DE UMA PESSOA NA UNIDADE
-- Em Acessos → Líderes por unidade, cada pessoa ganha botões: virar Líder, virar Aspira, virar temporário, tirar.
-- Este passo SÓ CRIA FUNÇÕES: não muda nem apaga nenhum dado ao ser rodado. Desfazer: 9_desfazer.sql.
-- Quem pode usar: Admin (todas as unidades) e Mentor (só nas unidades FIXAS dele, só em logins de Líder).
-- Não mexe em vendas, comissões, metas, Equipe nem contatos.
-- =====================================================================

-- Peça interna: tira a pessoa da vaga desta unidade (login de Líder fica INATIVO; nada é apagado)
create or replace function public.acesso_funcao_sair(p_unid text, p_email text, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.lideres_historico set fim = now(), motivo_fim = p_motivo
   where upper(trim(unidade)) = p_unid and fim is null and lower(trim(email)) = p_email;
  update public.usuarios_sistema set status = 'INATIVO', inativado_em = now(), inativado_motivo = p_motivo
   where lower(trim(email)) = p_email and upper(role) = 'LIDER' and upper(trim(unidade)) = p_unid and status = 'ATIVO';
end;
$$;

-- Peça interna: coloca a pessoa na vaga (a vaga já tem que estar livre)
create or replace function public.acesso_funcao_entrar(p_unid text, p_email text, p_posto text, p_nome text, p_tel text, p_quem text)
returns void language plpgsql security definer set search_path = public as $$
declare v_u public.usuarios_sistema; v_achou boolean; v_nome text;
begin
  select * into v_u from public.usuarios_sistema where lower(trim(email)) = p_email;
  v_achou := found;
  v_nome := upper(trim(coalesce(case when v_achou then v_u.nome end, p_nome, p_email)));
  if v_achou and v_u.status = 'ATIVO' and upper(v_u.role) in ('ADMIN', 'MENTOR') then
    null; -- Admin/Mentor marcado como líder: o login não muda, só o registro da vaga
  else
    if v_achou and upper(v_u.role) = 'RECEPCAO' then raise exception 'Este é o e-mail da Recepção de uma unidade.'; end if;
    if v_achou and v_u.status = 'ATIVO' and upper(v_u.role) = 'LIDER' and upper(trim(v_u.unidade)) <> p_unid then
      raise exception '% já é líder fixo de outra unidade (%).', v_nome, v_u.unidade;
    end if;
    if v_achou then
      update public.usuarios_sistema
         set role = 'LIDER', unidade = p_unid, posto = p_posto, status = 'ATIVO', inativado_em = null, inativado_motivo = null,
             telefone = coalesce(nullif(telefone, ''), p_tel), aprovado_por = p_quem, aprovado_em = now()
       where lower(trim(email)) = p_email;
    else
      insert into public.usuarios_sistema (email, nome, role, unidade, posto, telefone, status, aprovado_por, aprovado_em)
      values (p_email, v_nome, 'LIDER', p_unid, p_posto, p_tel, 'ATIVO', p_quem, now());
    end if;
  end if;
  insert into public.lideres_historico (unidade, email, nome, inicio, origem, posto)
  values (p_unid, p_email, v_nome, now(), 'mudança de função', p_posto);
  update public.acesso_solicitacoes set status = 'CANCELADO', decidido_em = now(), decidido_por = 'função definida por ' || p_quem
   where lower(trim(email)) = p_email and status = 'AGUARDANDO_APROVACAO';
end;
$$;
revoke execute on function public.acesso_funcao_sair(text, text, text) from public, anon, authenticated;
revoke execute on function public.acesso_funcao_entrar(text, text, text, text, text, text) from public, anon, authenticated;

-- A troca inteira: ou faz tudo, ou não faz nada.
-- p_destino: TITULAR (Líder), ASPIRA, TEMPORARIO ou SAIR.
-- p_ocupante (quando a vaga de destino tem outra pessoa): OUTRO_POSTO, TEMPORARIO ou SAIR.
-- p_subir_aspira: quando o Líder sai ou vira temporário, o Aspira vira Líder.
-- p_prazo/p_data: prazo de quem virar temporário. p_telefone: usado se o login não tiver WhatsApp.
create or replace function public.acesso_mudar_funcao(
  p_unidade text, p_email text, p_destino text, p_ocupante text default null, p_subir_aspira boolean default false,
  p_prazo text default null, p_data date default null, p_motivo text default null, p_telefone text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_unid    text := upper(trim(coalesce(p_unidade, '')));
  v_email   text := lower(trim(coalesce(p_email, '')));
  v_destino text := upper(trim(coalesce(p_destino, '')));
  v_ocup    text := upper(trim(coalesce(p_ocupante, '')));
  v_motivo  text := trim(coalesce(p_motivo, ''));
  v_quem    text := public.acesso_nome_de(public.acesso_email());
  v_admin   boolean := coalesce(public.seg_papel(), '') = 'ADMIN';
  v_de      text;      -- TITULAR, ASPIRA ou TEMP
  v_outro   text;
  v_oc      text;      -- e-mail de quem está na vaga de destino
  v_oc_vai  text;
  v_asp     text;      -- Aspira que sobe
  v_temp    text;      -- e-mail de quem vira temporário
  v_nome    text;
  v_tel     text;
  v_sair    text;
  t         public.acessos_temporarios;
  e         text;
begin
  if not public.acesso_pode_aprovar('LIDER', array[v_unid]) then
    raise exception 'Você não pode mexer nesta unidade (Admin: todas; Mentor: só as unidades dele).';
  end if;
  if v_destino not in ('TITULAR', 'ASPIRA', 'TEMPORARIO', 'SAIR') then raise exception 'Escolha a nova função.'; end if;
  perform pg_advisory_xact_lock(hashtext('funcao_lider:' || v_unid));

  select l.posto into v_de from public.acesso_lider_atual(v_unid) l where lower(trim(l.email)) = v_email limit 1;
  if v_de is null then
    select * into t from public.acessos_temporarios x
     where lower(trim(x.email)) = v_email and x.tipo = 'LIDER' and x.encerrado_em is null and public.acesso_hoje() between x.inicio and x.vale_ate
       and exists (select 1 from unnest(x.unidades) u where upper(trim(u)) = v_unid)
     order by x.vale_ate desc limit 1;
    if not found then raise exception 'Esta pessoa não é líder, aspira nem temporária desta unidade. Atualize a tela.'; end if;
    v_de := 'TEMP';
    if v_destino not in ('TITULAR', 'ASPIRA') then raise exception 'Para prorrogar ou encerrar o temporário, use a aba Temporários.'; end if;
  end if;
  if v_de = v_destino then raise exception 'A pessoa já está nesta função.'; end if;

  if v_destino in ('TITULAR', 'ASPIRA') then
    v_outro := case when v_destino = 'TITULAR' then 'ASPIRA' else 'TITULAR' end;
    select lower(trim(l.email)) into v_oc from public.acesso_lider_atual(v_unid) l where l.posto = v_destino and lower(trim(l.email)) <> v_email limit 1;
    if v_oc is not null then
      if v_ocup not in ('OUTRO_POSTO', 'TEMPORARIO', 'SAIR') then raise exception 'Escolha o que acontece com quem está nesta vaga.'; end if;
      if v_ocup = 'OUTRO_POSTO' then
        if exists (select 1 from public.acesso_lider_atual(v_unid) l where l.posto = v_outro and lower(trim(l.email)) not in (v_email, v_oc)) then
          raise exception 'A outra vaga também está ocupada. Escolha temporário ou sair.';
        end if;
        v_oc_vai := v_outro;
      else
        v_oc_vai := v_ocup;
      end if;
    end if;
  end if;

  if v_de = 'TITULAR' and v_destino in ('TEMPORARIO', 'SAIR') and p_subir_aspira then
    select lower(trim(l.email)) into v_asp from public.acesso_lider_atual(v_unid) l where l.posto = 'ASPIRA' and lower(trim(l.email)) <> v_email limit 1;
  end if;

  -- Mentor só mexe em login de Líder; Admin/Mentor marcados na vaga só o Admin muda, e não viram temporários
  foreach e in array array_remove(array[v_email, v_oc, v_asp], null) loop
    if exists (select 1 from public.usuarios_sistema where lower(trim(email)) = e and status = 'ATIVO' and upper(role) in ('ADMIN', 'MENTOR')) then
      if not v_admin then raise exception 'Só o Admin muda a função de um Admin ou Mentor.'; end if;
      if (e = v_email and v_destino = 'TEMPORARIO') or (e = v_oc and v_oc_vai = 'TEMPORARIO') then
        raise exception 'Admin e Mentor não viram líder temporário. Escolha outra opção.';
      end if;
    end if;
  end loop;

  v_temp := case when v_destino = 'TEMPORARIO' then v_email when v_oc_vai = 'TEMPORARIO' then v_oc end;
  if (v_destino in ('TEMPORARIO', 'SAIR') or v_oc_vai in ('TEMPORARIO', 'SAIR')) and length(v_motivo) < 5 then
    raise exception 'Informe o motivo (mínimo 5 letras).';
  end if;
  if v_temp is not null and coalesce(p_prazo, '') = '' then raise exception 'Escolha o prazo do temporário.'; end if;
  v_sair := case when v_motivo <> '' then v_motivo else 'Mudança de função por ' || v_quem end;

  -- 1) libera as vagas de todos os envolvidos
  foreach e in array array_remove(array[v_email, v_oc, v_asp], null) loop
    if not (e = v_email and v_de = 'TEMP') then perform public.acesso_funcao_sair(v_unid, e, v_sair); end if;
  end loop;

  -- 2) coloca nas vagas novas
  if v_destino in ('TITULAR', 'ASPIRA') then
    perform public.acesso_funcao_entrar(v_unid, v_email, v_destino,
      case when v_de = 'TEMP' then t.nome end, case when v_de = 'TEMP' then t.telefone end, v_quem);
  end if;
  if v_oc_vai in ('TITULAR', 'ASPIRA') then perform public.acesso_funcao_entrar(v_unid, v_oc, v_oc_vai, null, null, v_quem); end if;
  if v_asp is not null then perform public.acesso_funcao_entrar(v_unid, v_asp, 'TITULAR', null, null, v_quem); end if;

  -- 3) quem era temporário e ganhou vaga: esta unidade sai do acesso temporário (as outras ficam)
  if v_de = 'TEMP' then
    for t in select * from public.acessos_temporarios x
              where lower(trim(x.email)) = v_email and x.tipo = 'LIDER' and x.encerrado_em is null and public.acesso_hoje() <= x.vale_ate
                and exists (select 1 from unnest(x.unidades) u where upper(trim(u)) = v_unid)
    loop
      if cardinality(t.unidades) = 1 then
        update public.acessos_temporarios set encerrado_em = now(), encerrado_por = v_quem, motivo_encerramento = 'Passou a líder fixo' where id = t.id;
      else
        update public.acessos_temporarios set unidades = array(select u from unnest(t.unidades) u where upper(trim(u)) <> v_unid) where id = t.id;
      end if;
      perform public.acesso_log(v_email, 'TEMP_ENCERRADO', v_unid || ' · passou a líder fixo · por ' || v_quem);
    end loop;
  end if;

  -- 4) quem vira temporário (mesmas regras de prazo da aba Temporários)
  if v_temp is not null then
    select nome, regexp_replace(coalesce(nullif(telefone, ''), p_telefone, ''), '\D', '', 'g') into v_nome, v_tel
      from public.usuarios_sistema where lower(trim(email)) = v_temp;
    if v_nome is null then v_nome := public.acesso_nome_de(v_temp); end if;
    if position(' ' in trim(v_nome)) = 0 or length(trim(v_nome)) < 5 then v_nome := trim(v_nome) || ' (LIDER)'; end if;
    perform public.acesso_temp_liberar(v_temp, v_nome, v_tel, 'LIDER', array[v_unid], p_prazo, p_data, v_motivo);
  end if;

  perform public.acesso_log(v_email, 'TROCA_LIDER', v_unid || ': ' || v_de || ' → ' || v_destino
    || coalesce(' · na vaga estava ' || v_oc || ' → ' || v_oc_vai, '') || coalesce(' · Aspira subiu: ' || v_asp, '')
    || ' · por ' || v_quem || case when v_motivo <> '' then ' · ' || v_motivo else '' end);
  return jsonb_build_object('ok', true, 'de', v_de, 'para', v_destino, 'ocupante', v_oc, 'ocupante_para', v_oc_vai, 'subiu', v_asp);
end;
$$;
revoke execute on function public.acesso_mudar_funcao(text, text, text, text, boolean, text, date, text, text) from public, anon;
grant execute on function public.acesso_mudar_funcao(text, text, text, text, boolean, text, date, text, text) to authenticated;
notify pgrst, 'reload schema';

-- Conferência: esperado 3
select count(*) as funcoes_criadas from pg_proc where proname in ('acesso_mudar_funcao', 'acesso_funcao_sair', 'acesso_funcao_entrar');
