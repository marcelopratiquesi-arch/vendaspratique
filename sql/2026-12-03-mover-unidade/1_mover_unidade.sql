-- =====================================================================
-- ETAPA 3 DA GESTÃO DOS LÍDERES (03/12/2026, decisão do dono): MOVER LÍDER / ASPIRA DE UNIDADE
-- Admin move direto para qualquer unidade. Mentor: entre unidades dele move direto; para unidade de outro
-- Mentor vira PEDIDO e NADA muda até o outro aprovar. Uma pessoa por vez.
-- Rodar este passo só cria 1 tabela nova (vazia) e funções: não muda nem apaga nenhum dado.
-- Precisa antes do passo de sql/2026-12-03-funcoes-lider. Desfazer: 9_desfazer.sql.
-- Vendas, comissões, metas e contatos NÃO são mexidos (venda antiga fica na unidade onde foi feita).
-- O cadastro na Equipe só muda de unidade se a pessoa marcar "mover também" e for achado UM só cadastro.
-- =====================================================================

create table if not exists public.lideres_mudancas_unidade (
  id              bigserial primary key,
  email           text not null,
  nome            text,
  de_unidade      text not null,
  de_posto        text not null,
  para_unidade    text not null,
  para_posto      text not null,
  subir_aspira    boolean not null default false,
  mover_equipe    boolean not null default true,
  motivo          text not null,
  pedido_por      text not null,
  pedido_por_nome text,
  criado_em       timestamptz not null default now(),
  status          text not null default 'AGUARDANDO' check (status in ('AGUARDANDO', 'APROVADO', 'RECUSADO', 'CANCELADO')),
  decidido_em     timestamptz,
  decidido_por    text,
  resposta        text
);
create unique index if not exists lideres_mudancas_um_aguardando
  on public.lideres_mudancas_unidade (lower(trim(email))) where status = 'AGUARDANDO';
-- Sem nenhuma regra de acesso: só as funções abaixo leem e gravam
alter table public.lideres_mudancas_unidade enable row level security;
revoke all on public.lideres_mudancas_unidade from anon, authenticated;

-- Peça interna: faz a mudança inteira. Quem chama já conferiu a permissão.
create or replace function public.acesso_mover_executar(
  p_email text, p_de text, p_para text, p_posto text, p_subir boolean, p_equipe boolean,
  p_ocupante text, p_prazo text, p_data date, p_motivo text, p_quem text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_de_posto text;
  v_outro    text := case when p_posto = 'TITULAR' then 'ASPIRA' else 'TITULAR' end;
  v_ocup     text := upper(trim(coalesce(p_ocupante, '')));
  v_oc       text;
  v_oc_vai   text;
  v_asp      text;
  v_nome     text;
  v_tel      text;
  v_oc_nome  text;
  v_oc_tel   text;
  v_unid_ok  text;
  v_ids      bigint[];
  v_equipe   text := 'NAO_PEDIDO';
  v_admin    boolean := coalesce(public.seg_papel(), '') = 'ADMIN';
  t          public.acessos_temporarios;
  e          text;
begin
  perform pg_advisory_xact_lock(hashtext('funcao_lider:' || least(p_de, p_para)));
  perform pg_advisory_xact_lock(hashtext('funcao_lider:' || greatest(p_de, p_para)));

  select l.posto, l.nome, l.telefone into v_de_posto, v_nome, v_tel
    from public.acesso_lider_atual(p_de) l where lower(trim(l.email)) = p_email limit 1;
  if v_de_posto is null then raise exception 'Esta pessoa não é mais líder nem aspira de %. Atualize a tela.', p_de; end if;
  if exists (select 1 from public.acesso_lider_atual(p_para) l where lower(trim(l.email)) = p_email) then
    raise exception 'Esta pessoa já é líder ou aspira de %.', p_para;
  end if;

  select lower(trim(l.email)), l.nome, l.telefone into v_oc, v_oc_nome, v_oc_tel
    from public.acesso_lider_atual(p_para) l where l.posto = p_posto limit 1;
  if v_oc is not null then
    if v_ocup not in ('OUTRO_POSTO', 'TEMPORARIO', 'SAIR') then raise exception 'Escolha o que acontece com quem está na vaga de %.', p_para; end if;
    if v_ocup = 'OUTRO_POSTO' then
      if exists (select 1 from public.acesso_lider_atual(p_para) l where l.posto = v_outro and lower(trim(l.email)) <> v_oc) then
        raise exception 'A outra vaga também está ocupada. Escolha temporário ou sair.';
      end if;
      v_oc_vai := v_outro;
    else
      v_oc_vai := v_ocup;
    end if;
    if v_oc_vai = 'TEMPORARIO' and coalesce(p_prazo, '') = '' then raise exception 'Escolha o prazo do temporário.'; end if;
  end if;

  if v_de_posto = 'TITULAR' and p_subir then
    select lower(trim(l.email)) into v_asp from public.acesso_lider_atual(p_de) l where l.posto = 'ASPIRA' and lower(trim(l.email)) <> p_email limit 1;
  end if;

  -- Admin/Mentor marcado como líder: só o Admin mexe, e não vira temporário
  foreach e in array array_remove(array[p_email, v_oc, v_asp], null) loop
    if exists (select 1 from public.usuarios_sistema where lower(trim(email)) = e and status = 'ATIVO' and upper(role) in ('ADMIN', 'MENTOR')) then
      if not v_admin then raise exception 'Só o Admin muda a função de um Admin ou Mentor.'; end if;
      if e = v_oc and v_oc_vai = 'TEMPORARIO' then raise exception 'Admin e Mentor não viram líder temporário. Escolha outra opção.'; end if;
    end if;
  end loop;

  -- 1) libera as vagas
  perform public.acesso_funcao_sair(p_de, p_email, p_motivo);
  if v_asp is not null then perform public.acesso_funcao_sair(p_de, v_asp, p_motivo); end if;
  if v_oc is not null then perform public.acesso_funcao_sair(p_para, v_oc, p_motivo); end if;

  -- 2) coloca nas vagas novas
  perform public.acesso_funcao_entrar(p_para, p_email, p_posto, v_nome, v_tel, p_quem);
  if v_asp is not null then perform public.acesso_funcao_entrar(p_de, v_asp, 'TITULAR', null, null, p_quem); end if;
  if v_oc_vai in ('TITULAR', 'ASPIRA') then perform public.acesso_funcao_entrar(p_para, v_oc, v_oc_vai, null, null, p_quem); end if;

  -- 3) quem se mudou e era temporário no destino: o temporário daquela unidade acaba
  for t in select * from public.acessos_temporarios x
            where lower(trim(x.email)) = p_email and x.tipo = 'LIDER' and x.encerrado_em is null and public.acesso_hoje() <= x.vale_ate
              and exists (select 1 from unnest(x.unidades) u where upper(trim(u)) = p_para)
  loop
    if cardinality(t.unidades) = 1 then
      update public.acessos_temporarios set encerrado_em = now(), encerrado_por = p_quem, motivo_encerramento = 'Passou a líder fixo' where id = t.id;
    else
      update public.acessos_temporarios set unidades = array(select u from unnest(t.unidades) u where upper(trim(u)) <> p_para) where id = t.id;
    end if;
    perform public.acesso_log(p_email, 'TEMP_ENCERRADO', p_para || ' · passou a líder fixo · por ' || p_quem);
  end loop;

  -- 4) quem estava na vaga e vira temporário
  if v_oc_vai = 'TEMPORARIO' then
    v_oc_tel := regexp_replace(coalesce(v_oc_tel, ''), '\D', '', 'g');
    if position(' ' in trim(v_oc_nome)) = 0 or length(trim(v_oc_nome)) < 5 then v_oc_nome := trim(v_oc_nome) || ' (LIDER)'; end if;
    perform public.acesso_temp_liberar(v_oc, v_oc_nome, v_oc_tel, 'LIDER', array[p_para], p_prazo, p_data, p_motivo);
  end if;

  -- 5) cadastro na Equipe: só quando UM cadastro ativo da unidade de origem bate pelo nome ou pelo WhatsApp
  if p_equipe then
    select array_agg(c.id::bigint) into v_ids from public.colaboradores c
     where upper(trim(c.unidade)) = p_de and coalesce(c.ativo, true)
       and (translate(upper(regexp_replace(trim(c.nome), '\s+', ' ', 'g')), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'AAAAAEEEEIIIIOOOOOUUUUC')
              = translate(upper(regexp_replace(trim(coalesce(v_nome, '')), '\s+', ' ', 'g')), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'AAAAAEEEEIIIIOOOOOUUUUC')
            or (length(regexp_replace(coalesce(v_tel, ''), '\D', '', 'g')) >= 10
                and length(regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g')) >= 10
                and right(regexp_replace(c.telefone, '\D', '', 'g'), 8) = right(regexp_replace(v_tel, '\D', '', 'g'), 8)));
    if coalesce(cardinality(v_ids), 0) = 1 then
      select nome into v_unid_ok from public.unidades where upper(trim(nome)) = p_para limit 1;
      update public.colaboradores set unidade = coalesce(v_unid_ok, p_para) where id = v_ids[1];
      v_equipe := 'MOVIDO';
    else
      v_equipe := case when v_ids is null then 'NAO_ACHOU' else 'MAIS_DE_UM' end;
    end if;
  end if;

  perform public.acesso_log(p_email, 'TROCA_LIDER', 'Mudou de ' || p_de || ' (' || v_de_posto || ') para ' || p_para || ' (' || p_posto || ')'
    || coalesce(' · na vaga estava ' || v_oc || ' → ' || v_oc_vai, '') || coalesce(' · Aspira subiu: ' || v_asp, '')
    || ' · Equipe: ' || v_equipe || ' · por ' || p_quem || ' · ' || p_motivo);
  return jsonb_build_object('ok', true, 'situacao', 'MOVIDO', 'equipe', v_equipe);
end;
$$;
revoke execute on function public.acesso_mover_executar(text, text, text, text, boolean, boolean, text, text, date, text, text) from public, anon, authenticated;

-- Mover (ou pedir, quando a unidade de destino é de outro Mentor)
create or replace function public.acesso_mover_unidade(
  p_email text, p_de text, p_para text, p_posto text, p_subir_aspira boolean default true, p_mover_equipe boolean default true,
  p_ocupante text default null, p_prazo text default null, p_data date default null, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_email  text := lower(trim(coalesce(p_email, '')));
  v_de     text := upper(trim(coalesce(p_de, '')));
  v_para   text := upper(trim(coalesce(p_para, '')));
  v_posto  text := upper(trim(coalesce(p_posto, '')));
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_quem   text := public.acesso_nome_de(public.acesso_email());
  v_de_posto text;
  v_nome     text;
begin
  if not public.acesso_pode_aprovar('LIDER', array[v_de]) then
    raise exception 'Você não pode mover pessoas desta unidade (Admin: todas; Mentor: só as unidades dele).';
  end if;
  if v_posto not in ('TITULAR', 'ASPIRA') then raise exception 'Escolha a função na unidade nova.'; end if;
  if v_para = v_de or not exists (select 1 from public.unidades where upper(trim(nome)) = v_para and coalesce(ativa, true)) then
    raise exception 'Escolha outra unidade (ativa) de destino.';
  end if;
  if length(v_motivo) < 5 then raise exception 'Informe o motivo (mínimo 5 letras).'; end if;
  if exists (select 1 from public.lideres_mudancas_unidade where lower(trim(email)) = v_email and status = 'AGUARDANDO') then
    raise exception 'Já existe um pedido de mudança esperando para esta pessoa. Cancele o pedido antes.';
  end if;

  if public.acesso_pode_aprovar('LIDER', array[v_para]) then
    return public.acesso_mover_executar(v_email, v_de, v_para, v_posto, p_subir_aspira, p_mover_equipe, p_ocupante, p_prazo, p_data, v_motivo, v_quem);
  end if;

  select l.posto, l.nome into v_de_posto, v_nome from public.acesso_lider_atual(v_de) l where lower(trim(l.email)) = v_email limit 1;
  if v_de_posto is null then raise exception 'Esta pessoa não é líder nem aspira desta unidade. Atualize a tela.'; end if;
  if exists (select 1 from public.usuarios_sistema where lower(trim(email)) = v_email and status = 'ATIVO' and upper(role) in ('ADMIN', 'MENTOR')) then
    raise exception 'Só o Admin muda a função de um Admin ou Mentor.';
  end if;
  insert into public.lideres_mudancas_unidade
    (email, nome, de_unidade, de_posto, para_unidade, para_posto, subir_aspira, mover_equipe, motivo, pedido_por, pedido_por_nome)
  values (v_email, v_nome, v_de, v_de_posto, v_para, v_posto, coalesce(p_subir_aspira, false), coalesce(p_mover_equipe, false), v_motivo,
          public.acesso_email(), v_quem);
  perform public.acesso_log(v_email, 'TROCA_LIDER', 'Pedido de mudança: ' || v_de || ' → ' || v_para || ' · por ' || v_quem || ' · ' || v_motivo);
  return jsonb_build_object('ok', true, 'situacao', 'PEDIDO');
end;
$$;

-- Aprovar ou recusar: quem manda na unidade de DESTINO (Mentor dela ou Admin)
create or replace function public.acesso_mover_responder(
  p_id bigint, p_aprovar boolean, p_ocupante text default null, p_prazo text default null, p_data date default null, p_resposta text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p        public.lideres_mudancas_unidade;
  v_quem   text := public.acesso_nome_de(public.acesso_email());
  v_texto  text := trim(coalesce(p_resposta, ''));
  v_r      jsonb;
begin
  select * into p from public.lideres_mudancas_unidade where id = p_id for update;
  if not found or p.status <> 'AGUARDANDO' then raise exception 'Este pedido não está mais esperando. Atualize a tela.'; end if;
  if not public.acesso_pode_aprovar('LIDER', array[p.para_unidade]) then
    raise exception 'Quem responde é o Mentor da unidade de destino ou o Admin.';
  end if;
  if not p_aprovar then
    if length(v_texto) < 5 then raise exception 'Informe o motivo da recusa (mínimo 5 letras).'; end if;
    update public.lideres_mudancas_unidade set status = 'RECUSADO', decidido_em = now(), decidido_por = v_quem, resposta = v_texto where id = p.id;
    perform public.acesso_log(p.email, 'TROCA_LIDER', 'Pedido recusado: ' || p.de_unidade || ' → ' || p.para_unidade || ' · por ' || v_quem || ' · ' || v_texto);
    return jsonb_build_object('ok', true, 'situacao', 'RECUSADO');
  end if;
  -- quem pediu ainda precisa mandar na unidade de origem
  if not exists (select 1 from public.usuarios_sistema u where lower(trim(u.email)) = lower(p.pedido_por) and u.status = 'ATIVO'
                   and (upper(u.role) = 'ADMIN' or (upper(u.role) = 'MENTOR' and exists (
                         select 1 from public.mentor_unidades m where lower(trim(m.mentor_email)) = lower(p.pedido_por)
                            and public.seg_normalizar(m.unidade) = public.seg_normalizar(p.de_unidade))))) then
    raise exception 'Quem pediu não é mais responsável pela unidade de origem. Recuse o pedido.';
  end if;
  v_r := public.acesso_mover_executar(lower(trim(p.email)), p.de_unidade, p.para_unidade, p.para_posto, p.subir_aspira, p.mover_equipe,
                                      p_ocupante, p_prazo, p_data, p.motivo, v_quem);
  update public.lideres_mudancas_unidade set status = 'APROVADO', decidido_em = now(), decidido_por = v_quem, resposta = nullif(v_texto, '') where id = p.id;
  return v_r;
end;
$$;

-- Quem pediu (ou o Admin) desiste
create or replace function public.acesso_mover_cancelar(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.lideres_mudancas_unidade
     set status = 'CANCELADO', decidido_em = now(), decidido_por = public.acesso_nome_de(public.acesso_email())
   where id = p_id and status = 'AGUARDANDO'
     and (lower(pedido_por) = public.acesso_email() or coalesce(public.seg_papel(), '') = 'ADMIN');
  if not found then raise exception 'Só quem pediu (ou o Admin) cancela, e só enquanto o pedido está esperando.'; end if;
end;
$$;

-- O que a tela precisa: unidades que existem, quais são minhas e os pedidos (esperando + respondidos nos últimos 7 dias)
create or replace function public.acesso_mover_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_papel text := coalesce(public.seg_papel(), '');
begin
  if v_papel not in ('ADMIN', 'MENTOR') then return jsonb_build_object('unidades', '[]'::jsonb, 'minhas', '[]'::jsonb, 'pedidos', '[]'::jsonb); end if;
  return jsonb_build_object(
    'unidades', coalesce((select jsonb_agg(upper(trim(nome)) order by nome) from public.unidades where coalesce(ativa, true)), '[]'::jsonb),
    'minhas', coalesce((select jsonb_agg(upper(trim(nome)) order by nome) from public.unidades
                         where coalesce(ativa, true) and public.acesso_pode_aprovar('LIDER', array[nome::text])), '[]'::jsonb),
    'pedidos', coalesce((select jsonb_agg(x.linha order by x.criado_em desc) from (
        select p.criado_em, to_jsonb(p) || jsonb_build_object(
                 'pode_decidir', p.status = 'AGUARDANDO' and public.acesso_pode_aprovar('LIDER', array[p.para_unidade]),
                 'pode_cancelar', p.status = 'AGUARDANDO' and (lower(p.pedido_por) = public.acesso_email() or v_papel = 'ADMIN'),
                 'ocupantes', case when p.status = 'AGUARDANDO' and public.acesso_pode_aprovar('LIDER', array[p.para_unidade])
                    then coalesce((select jsonb_agg(jsonb_build_object('email', l.email, 'nome', l.nome, 'telefone', l.telefone, 'role', l.role, 'posto', l.posto))
                                     from public.acesso_lider_atual(p.para_unidade) l), '[]'::jsonb)
                    else '[]'::jsonb end) as linha
          from public.lideres_mudancas_unidade p
         where (p.status = 'AGUARDANDO' or p.decidido_em > now() - interval '7 days')
           and (public.acesso_pode_aprovar('LIDER', array[p.para_unidade]) or public.acesso_pode_aprovar('LIDER', array[p.de_unidade])
                or lower(p.pedido_por) = public.acesso_email())) x), '[]'::jsonb));
end;
$$;

do $$ declare f text; begin
  foreach f in array array['acesso_mover_unidade(text,text,text,text,boolean,boolean,text,text,date,text)',
    'acesso_mover_responder(bigint,boolean,text,text,date,text)', 'acesso_mover_cancelar(bigint)', 'acesso_mover_listar()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Conferência: esperado funcoes = 5, tabela = 1, pedidos = 0
select (select count(*) from pg_proc where proname in ('acesso_mover_executar', 'acesso_mover_unidade', 'acesso_mover_responder', 'acesso_mover_cancelar', 'acesso_mover_listar')) as funcoes,
       (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'lideres_mudancas_unidade') as tabela,
       (select count(*) from public.lideres_mudancas_unidade) as pedidos;
