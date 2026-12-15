-- =====================================================================
-- COLABORADOR EM VÁRIAS UNIDADES · PASSO 1 (15/12/2026, decisões do dono)
-- Um cadastro só (CPF, conta Inter, telefone, setor e turno iguais), com uma lista de unidades, como o Mentor.
--   - A unidade que já está no cadastro continua sendo a PRINCIPAL. Nada que existe hoje muda.
--   - Tabela nova colaboradores_unidades (pessoa + unidade extra) e tabela de pedidos do Líder.
--   - Admin e Mentor (nas unidades dele) vinculam direto. Líder PEDE; Admin ou Mentor aprovam.
--   - Líder tira a pessoa só da unidade dele. Desligar da empresa continua sendo do cadastro (Admin/Mentor).
--   - Quem tem unidade extra passa a ser LIDO nessa unidade (regra seg_colab_ver e equipe_basica).
-- Nenhuma venda, comissão ou cadastro é alterado por este passo. Desfazer: 9_desfazer.sql
-- RODAR SÓ DEPOIS DO PASSO 0.
-- =====================================================================

-- ---------- Tabelas ----------
create table if not exists public.colaboradores_unidades (
  id             bigserial primary key,
  colaborador_id integer not null references public.colaboradores(id) on delete cascade,
  unidade        text not null,
  criado_em      timestamptz not null default now(),
  criado_por     text,
  unique (colaborador_id, unidade)
);
create index if not exists colaboradores_unidades_unidade_idx on public.colaboradores_unidades (unidade);
alter table public.colaboradores_unidades enable row level security;

create table if not exists public.colaboradores_vinculos_pedidos (
  id               bigserial primary key,
  colaborador_id   integer not null,
  colaborador_nome text,
  unidade_origem   text,
  unidade_destino  text not null,
  motivo           text,
  pedido_por       text not null,
  pedido_por_nome  text,
  criado_em        timestamptz not null default now(),
  status           text not null default 'AGUARDANDO' check (status in ('AGUARDANDO', 'APROVADO', 'RECUSADO')),
  decidido_em      timestamptz,
  decidido_por     text,
  resposta         text
);
create unique index if not exists colab_vinculo_pedido_um_aguardando
  on public.colaboradores_vinculos_pedidos (colaborador_id, upper(trim(unidade_destino))) where status = 'AGUARDANDO';
alter table public.colaboradores_vinculos_pedidos enable row level security;
revoke all on public.colaboradores_vinculos_pedidos from anon, authenticated;

create table if not exists public.colaboradores_unidades_log (
  id             bigserial primary key,
  colaborador_id integer,
  nome           text,
  unidade        text,
  acao           text not null,
  quem           text,
  quando         timestamptz not null default now()
);
alter table public.colaboradores_unidades_log enable row level security;
revoke all on public.colaboradores_unidades_log from anon, authenticated;

-- ---------- Ajudantes (leem sem passar pela regra de acesso, para as duas regras não se chamarem em volta) ----------
create or replace function public.equipe_vinculo_em_minhas(p_id integer)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.colaboradores_unidades v
                 where v.colaborador_id = p_id
                   and public.seg_normalizar(v.unidade) = any ((public.seg_minhas_unidades())::text[]))
$$;
create or replace function public.equipe_principal_em_minhas(p_id integer)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.colaboradores c
                 where c.id = p_id
                   and public.seg_normalizar(c.unidade) = any ((public.seg_minhas_unidades())::text[]))
$$;
revoke all on function public.equipe_vinculo_em_minhas(integer) from public, anon;
revoke all on function public.equipe_principal_em_minhas(integer) from public, anon;
grant execute on function public.equipe_vinculo_em_minhas(integer) to authenticated;
grant execute on function public.equipe_principal_em_minhas(integer) to authenticated;

-- ---------- Regras de acesso ----------
drop policy if exists colab_unid_ver on public.colaboradores_unidades;
create policy colab_unid_ver on public.colaboradores_unidades for select to authenticated using (
  (select public.seg_papel()) is not null
  and ((select public.seg_eh_global())
       or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
       or public.equipe_principal_em_minhas(colaborador_id)));
-- Sem regra de gravar: só as funções abaixo mexem nos vínculos.

-- Quem tem unidade extra também é lido nessa unidade (o resto da regra é o texto de 14/12/2026)
alter policy seg_colab_ver on public.colaboradores using (
  (select public.seg_papel()) is not null
  and ((select public.seg_papel()) <> 'RECEPCAO' or (select public.seg_pode('802')))
  and ((select public.seg_eh_global())
       or public.seg_normalizar(unidade) = any ((select public.seg_minhas_unidades())::text[])
       or lower(trim(coalesce(email, ''))) = lower(trim(coalesce((select auth.jwt() ->> 'email'), '')))
       or public.equipe_vinculo_em_minhas(id)));

create or replace function public.equipe_basica()
returns table (id integer, nome text, role text, unidade text, ativo boolean, turno text, desligado_em date, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.role, c.unidade, c.ativo, c.turno, c.desligado_em, c.created_at
  from public.colaboradores c
  where (select public.seg_papel()) is not null
    and ((select public.seg_eh_global())
         or public.seg_normalizar(c.unidade) = any ((select public.seg_minhas_unidades())::text[])
         or public.equipe_vinculo_em_minhas(c.id))
$$;
revoke all on function public.equipe_basica() from public, anon;
grant execute on function public.equipe_basica() to authenticated;

-- ---------- Funções ----------
-- Quem é o dono deste CPF na Equipe (o Líder não lê o cadastro de outra unidade; esta consulta devolve só o necessário)
create or replace function public.equipe_achar_por_cpf(p_cpf text)
returns table (id integer, nome text, unidade text, ativo boolean, unidades text[])
language sql stable security definer set search_path = public as $$
  select c.id, c.nome::text, c.unidade::text, c.ativo,
         array_cat(array[c.unidade::text], coalesce((select array_agg(v.unidade::text order by v.id) from public.colaboradores_unidades v where v.colaborador_id = c.id), '{}'::text[]))
  from public.colaboradores c
  where coalesce((select public.seg_papel()), '') in ('ADMIN', 'MENTOR', 'LIDER')
    and (select public.seg_pode('807'))
    and length(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g')) = 11
    and regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = regexp_replace(p_cpf, '\D', '', 'g')
$$;
revoke all on function public.equipe_achar_por_cpf(text) from public, anon;
grant execute on function public.equipe_achar_por_cpf(text) to authenticated;

-- Peça interna: confere a pessoa e a unidade e devolve o nome certo da unidade
create or replace function public.equipe_conferir_vinculo(p_id integer, p_unidade text)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_unid text; c public.colaboradores;
begin
  select u.nome into v_unid from public.unidades u where public.seg_normalizar(u.nome) = public.seg_normalizar(p_unidade) limit 1;
  if v_unid is null then raise exception 'Unidade não encontrada: %.', p_unidade; end if;
  select * into c from public.colaboradores where id = p_id;
  if c.id is null then raise exception 'Colaborador não encontrado.'; end if;
  if c.ativo is false then raise exception '% está desligado. Reative o cadastro antes de vincular a outra unidade.', c.nome; end if;
  if public.seg_normalizar(c.unidade) = public.seg_normalizar(v_unid)
     or exists (select 1 from public.colaboradores_unidades v where v.colaborador_id = p_id and public.seg_normalizar(v.unidade) = public.seg_normalizar(v_unid)) then
    raise exception '% já trabalha em %.', c.nome, v_unid;
  end if;
  return v_unid;
end $$;
revoke all on function public.equipe_conferir_vinculo(integer, text) from public, anon, authenticated;

create or replace function public.equipe_vincular_unidade(p_id integer, p_unidade text)
returns void language plpgsql security definer set search_path = public as $$
declare v_unid text; v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v_nome text;
begin
  if coalesce((select public.seg_papel()), '') not in ('ADMIN', 'MENTOR') or not (select public.seg_pode('807')) then
    raise exception 'Só o Admin e o Mentor vinculam direto. O Líder pede, e o Admin ou o Mentor liberam.';
  end if;
  if not public.seg_ve_unidade(p_unidade) then raise exception 'Você não tem acesso a esta unidade.'; end if;
  v_unid := public.equipe_conferir_vinculo(p_id, p_unidade);
  insert into public.colaboradores_unidades (colaborador_id, unidade, criado_por) values (p_id, v_unid, v_email);
  select nome into v_nome from public.colaboradores where id = p_id;
  insert into public.colaboradores_unidades_log (colaborador_id, nome, unidade, acao, quem) values (p_id, v_nome, v_unid, 'VINCULOU', v_email);
  update public.colaboradores_vinculos_pedidos set status = 'APROVADO', decidido_em = now(), decidido_por = v_email, resposta = 'Vinculado direto'
   where colaborador_id = p_id and public.seg_normalizar(unidade_destino) = public.seg_normalizar(v_unid) and status = 'AGUARDANDO';
end $$;
revoke all on function public.equipe_vincular_unidade(integer, text) from public, anon;
grant execute on function public.equipe_vincular_unidade(integer, text) to authenticated;

-- Tira da unidade. Se for a principal e a pessoa tem outra, a outra passa a ser a principal. Se for a única, use Desligar.
create or replace function public.equipe_tirar_da_unidade(p_id integer, p_unidade text)
returns void language plpgsql security definer set search_path = public as $$
declare c public.colaboradores; v public.colaboradores_unidades; v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if coalesce((select public.seg_papel()), '') not in ('ADMIN', 'MENTOR', 'LIDER') or not (select public.seg_pode('807')) then
    raise exception 'Sem permissão para tirar da unidade.';
  end if;
  if not public.seg_ve_unidade(p_unidade) then raise exception 'Você não tem acesso a esta unidade.'; end if;
  select * into c from public.colaboradores where id = p_id;
  if c.id is null then raise exception 'Colaborador não encontrado.'; end if;
  select * into v from public.colaboradores_unidades where colaborador_id = p_id and public.seg_normalizar(unidade) = public.seg_normalizar(p_unidade);
  if v.id is not null then
    delete from public.colaboradores_unidades where id = v.id;
    insert into public.colaboradores_unidades_log (colaborador_id, nome, unidade, acao, quem) values (p_id, c.nome, v.unidade, 'TIROU', v_email);
    return;
  end if;
  if public.seg_normalizar(c.unidade) = public.seg_normalizar(p_unidade) then
    select * into v from public.colaboradores_unidades where colaborador_id = p_id order by id limit 1;
    if v.id is null then raise exception '% só trabalha nesta unidade. Para tirar da empresa, use Desligar.', c.nome; end if;
    update public.colaboradores set unidade = v.unidade where id = p_id;
    delete from public.colaboradores_unidades where id = v.id;
    insert into public.colaboradores_unidades_log (colaborador_id, nome, unidade, acao, quem) values (p_id, c.nome, c.unidade, 'TIROU (era a principal; agora é ' || v.unidade || ')', v_email);
    return;
  end if;
  raise exception '% não trabalha em %.', c.nome, p_unidade;
end $$;
revoke all on function public.equipe_tirar_da_unidade(integer, text) from public, anon;
grant execute on function public.equipe_tirar_da_unidade(integer, text) to authenticated;

create or replace function public.equipe_pedir_vinculo(p_id integer, p_unidade text, p_motivo text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_unid text; c public.colaboradores; v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v_quem text; v_id bigint;
begin
  if coalesce((select public.seg_papel()), '') not in ('ADMIN', 'MENTOR', 'LIDER') or not (select public.seg_pode('807')) then
    raise exception 'Sem permissão para pedir.';
  end if;
  if not public.seg_ve_unidade(p_unidade) then raise exception 'Você só pede para a sua própria unidade.'; end if;
  v_unid := public.equipe_conferir_vinculo(p_id, p_unidade);
  select * into c from public.colaboradores where id = p_id;
  select nome into v_quem from public.usuarios_sistema where lower(trim(email)) = v_email limit 1;
  begin
    insert into public.colaboradores_vinculos_pedidos (colaborador_id, colaborador_nome, unidade_origem, unidade_destino, motivo, pedido_por, pedido_por_nome)
    values (p_id, c.nome, c.unidade, v_unid, nullif(trim(coalesce(p_motivo, '')), ''), v_email, v_quem) returning id into v_id;
  exception when unique_violation then
    raise exception 'Já existe um pedido aguardando para % em %.', c.nome, v_unid;
  end;
  return v_id;
end $$;
revoke all on function public.equipe_pedir_vinculo(integer, text, text) from public, anon;
grant execute on function public.equipe_pedir_vinculo(integer, text, text) to authenticated;

create or replace function public.equipe_pedidos_listar()
returns table (id bigint, colaborador_id integer, colaborador_nome text, unidade_origem text, unidade_destino text, motivo text,
               pedido_por text, pedido_por_nome text, criado_em timestamptz, status text, decidido_por text, decidido_em timestamptz,
               resposta text, pode_decidir boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.colaborador_id, p.colaborador_nome, p.unidade_origem, p.unidade_destino, p.motivo, p.pedido_por, p.pedido_por_nome,
         p.criado_em, p.status, p.decidido_por, p.decidido_em, p.resposta,
         (p.status = 'AGUARDANDO' and ((select public.seg_papel()) = 'ADMIN'
            or ((select public.seg_papel()) = 'MENTOR' and (public.seg_ve_unidade(p.unidade_destino) or public.seg_ve_unidade(p.unidade_origem)))))
  from public.colaboradores_vinculos_pedidos p
  where (select public.seg_papel()) is not null
    and (p.status = 'AGUARDANDO' or p.decidido_em > now() - interval '7 days')
    and ((select public.seg_papel()) = 'ADMIN'
         or p.pedido_por = lower(coalesce(auth.jwt() ->> 'email', ''))
         or ((select public.seg_papel()) = 'MENTOR' and (public.seg_ve_unidade(p.unidade_destino) or public.seg_ve_unidade(p.unidade_origem))))
  order by (p.status = 'AGUARDANDO') desc, p.criado_em desc
$$;
revoke all on function public.equipe_pedidos_listar() from public, anon;
grant execute on function public.equipe_pedidos_listar() to authenticated;

create or replace function public.equipe_decidir_vinculo(p_pedido bigint, p_aprovar boolean, p_resposta text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.colaboradores_vinculos_pedidos; v_unid text; v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  select * into p from public.colaboradores_vinculos_pedidos where id = p_pedido for update;
  if p.id is null then raise exception 'Pedido não encontrado.'; end if;
  if p.status <> 'AGUARDANDO' then raise exception 'Este pedido já foi respondido.'; end if;
  if not (coalesce((select public.seg_papel()), '') = 'ADMIN'
          or (coalesce((select public.seg_papel()), '') = 'MENTOR' and (public.seg_ve_unidade(p.unidade_destino) or public.seg_ve_unidade(p.unidade_origem)))) then
    raise exception 'Só o Admin ou o Mentor dessas unidades respondem este pedido.';
  end if;
  if p_aprovar then
    v_unid := public.equipe_conferir_vinculo(p.colaborador_id, p.unidade_destino);
    insert into public.colaboradores_unidades (colaborador_id, unidade, criado_por) values (p.colaborador_id, v_unid, v_email);
    insert into public.colaboradores_unidades_log (colaborador_id, nome, unidade, acao, quem) values (p.colaborador_id, p.colaborador_nome, v_unid, 'VINCULOU (pedido de ' || p.pedido_por || ')', v_email);
  end if;
  update public.colaboradores_vinculos_pedidos
     set status = case when p_aprovar then 'APROVADO' else 'RECUSADO' end, decidido_em = now(), decidido_por = v_email,
         resposta = nullif(trim(coalesce(p_resposta, '')), '')
   where id = p_pedido;
end $$;
revoke all on function public.equipe_decidir_vinculo(bigint, boolean, text) from public, anon;
grant execute on function public.equipe_decidir_vinculo(bigint, boolean, text) to authenticated;

-- O Líder (ou Mentor) de uma unidade EXTRA completa dados que faltam no cadastro compartilhado (conta Inter, telefone...).
-- Só estes campos; a unidade principal nunca é mexida por aqui.
create or replace function public.equipe_atualizar_vinculado(p_id integer, p_campos jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.colaboradores;
begin
  if coalesce((select public.seg_papel()), '') not in ('ADMIN', 'MENTOR', 'LIDER') or not (select public.seg_pode('807')) then
    raise exception 'Sem permissão para editar a equipe.';
  end if;
  if not ((select public.seg_eh_global()) or public.equipe_vinculo_em_minhas(p_id) or public.equipe_principal_em_minhas(p_id)) then
    raise exception 'Esta pessoa não trabalha em nenhuma unidade sua.';
  end if;
  update public.colaboradores set
    telefone   = case when p_campos ? 'telefone'   then p_campos ->> 'telefone' else telefone end,
    tipo_conta = case when p_campos ? 'tipo_conta' then p_campos ->> 'tipo_conta' else tipo_conta end,
    conta_inter= case when p_campos ? 'conta_inter' then nullif(p_campos ->> 'conta_inter', '') else conta_inter end,
    role       = case when p_campos ? 'role'       then p_campos ->> 'role' else role end,
    turno      = case when p_campos ? 'turno'      then nullif(p_campos ->> 'turno', '') else turno end,
    cpf        = case when p_campos ? 'cpf'        then p_campos ->> 'cpf' else cpf end
  where id = p_id returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.equipe_atualizar_vinculado(integer, jsonb) from public, anon;
grant execute on function public.equipe_atualizar_vinculado(integer, jsonb) to authenticated;

-- Avisos em tempo real quando alguém é vinculado (se a tabela já estiver na lista, não faz nada)
do $$ begin
  alter publication supabase_realtime add table public.colaboradores_unidades;
exception when others then null;
end $$;

notify pgrst, 'reload schema';

-- Conferência (MANDE ESTE RESULTADO): 3 tabelas, 9 funções novas, regra com "vinculo", e os totais iguais aos do passo 0
select 'tabelas novas (3)' as item, count(*)::text as valor from information_schema.tables where table_schema = 'public' and table_name in ('colaboradores_unidades', 'colaboradores_vinculos_pedidos', 'colaboradores_unidades_log')
union all select 'funções novas (9)', count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('equipe_vinculo_em_minhas', 'equipe_principal_em_minhas', 'equipe_achar_por_cpf', 'equipe_conferir_vinculo', 'equipe_vincular_unidade', 'equipe_tirar_da_unidade', 'equipe_pedir_vinculo', 'equipe_pedidos_listar', 'equipe_decidir_vinculo')
union all select 'função atualizar vinculado (1)', count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'equipe_atualizar_vinculado'
union all select 'regra seg_colab_ver lê vínculos (true)', (qual like '%equipe_vinculo_em_minhas%')::text from pg_policies where schemaname = 'public' and tablename = 'colaboradores' and policyname = 'seg_colab_ver'
union all select 'colaboradores (igual à cópia)', count(*)::text from public.colaboradores
union all select 'vínculos criados (0)', count(*)::text from public.colaboradores_unidades;
