-- =====================================================================
-- ABA PERGUNTAS · PASSO 1 (14/12/2026, decisão do dono)
-- Cria DUAS tabelas novas e as funções delas. NÃO mexe em vendas, comissão, metas nem cadastro.
--   perguntas_feitas = o caderno (o que foi perguntado, se ajudou). Fica 12 meses.
--   perguntas_ensino = o que o Admin ensinou (apelidos e respostas). Fica para sempre.
-- Quem pode: cada pessoa grava e vota só na PRÓPRIA pergunta (pelas funções). Só o Admin lê o caderno, ensina e apaga.
-- CPF, telefone e e-mail são trocados por [número] / [e-mail] antes de gravar, pelo próprio banco.
-- Também cadastra as permissões 014 (Perguntas, todos) e 015 (Ensinar, só Admin).
-- Pode rodar de novo sem problema. Desfazer: 9_desfazer.sql
-- =====================================================================
create table if not exists public.perguntas_feitas (
  id bigint generated always as identity primary key,
  pergunta text not null,
  resposta text,
  respondida boolean not null default true,
  voto text check (voto in ('sim', 'nao')),
  esperado text,
  sugestao text,
  resolvida boolean not null default false,
  quem text,
  email text,
  unidade text,
  criado_em timestamptz not null default now()
);
create index if not exists perguntas_feitas_criado_idx on public.perguntas_feitas (criado_em);

create table if not exists public.perguntas_ensino (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('apelido', 'resposta')),
  de text,
  para text,
  pergunta text,
  modo text check (modo in ('igual', 'texto')),
  valor text,
  publico text not null default 'TODOS' check (publico in ('TODOS', 'GESTAO', 'ADMIN')),
  quem text,
  criado_em timestamptz not null default now(),
  check ((tipo = 'apelido' and trim(coalesce(de, '')) <> '' and trim(coalesce(para, '')) <> '')
      or (tipo = 'resposta' and trim(coalesce(pergunta, '')) <> '' and modo is not null and trim(coalesce(valor, '')) <> ''))
);

alter table public.perguntas_feitas enable row level security;
alter table public.perguntas_ensino enable row level security;
revoke all on public.perguntas_feitas, public.perguntas_ensino from anon, authenticated;
grant select, delete on public.perguntas_feitas to authenticated;
grant update (resolvida) on public.perguntas_feitas to authenticated;
grant select, insert, update, delete on public.perguntas_ensino to authenticated;

-- A MESMA regra do esconderPessoais (src/pages/Perguntas/motor/texto.js): mudou uma, mudar a outra
create or replace function public.perguntas_esconder(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(p, '[^\s@]+@[^\s@]+\.[^\s@]+', '[e-mail]', 'g'), '\+?\d([\s().-]*\d){7,}', '[número]', 'g')
$$;

-- Antes de gravar: esconde dados pessoais e corta textos longos
create or replace function public.perguntas_antes_de_gravar()
returns trigger language plpgsql set search_path = public as $$
begin
  new.pergunta := left(public.perguntas_esconder(new.pergunta), 300);
  new.resposta := left(public.perguntas_esconder(new.resposta), 500);
  new.esperado := left(public.perguntas_esconder(new.esperado), 300);
  new.sugestao := left(public.perguntas_esconder(new.sugestao), 300);
  return new;
end;
$$;
drop trigger if exists perguntas_antes_de_gravar_gatilho on public.perguntas_feitas;
create trigger perguntas_antes_de_gravar_gatilho before insert or update on public.perguntas_feitas
  for each row execute function public.perguntas_antes_de_gravar();

-- ---------- CADERNO ----------
drop policy if exists perguntas_feitas_ver on public.perguntas_feitas;
create policy perguntas_feitas_ver on public.perguntas_feitas for select to authenticated using ((select public.seg_eh_global()));
drop policy if exists perguntas_feitas_resolver on public.perguntas_feitas;
create policy perguntas_feitas_resolver on public.perguntas_feitas for update to authenticated using ((select public.seg_eh_global())) with check ((select public.seg_eh_global()));
drop policy if exists perguntas_feitas_apagar on public.perguntas_feitas;
create policy perguntas_feitas_apagar on public.perguntas_feitas for delete to authenticated using ((select public.seg_eh_global()));

-- Guarda a pergunta (p_id vazio) ou completa a MESMA linha (quando a pessoa tocou num botão). Quem perguntou vem do login.
create or replace function public.perguntas_gravar(
  p_pergunta text, p_resposta text, p_respondida boolean, p_unidade text default null, p_sugestao text default null, p_id bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(auth.jwt() ->> 'email'));
  v_id bigint;
begin
  if coalesce(v_email, '') = '' or not coalesce(public.seg_pode('014'), false) then raise exception 'Sem permissão para usar a aba Perguntas.'; end if;
  if trim(coalesce(p_pergunta, '')) = '' then raise exception 'Pergunta vazia.'; end if;
  if p_id is not null then
    update public.perguntas_feitas set resposta = p_resposta, respondida = coalesce(p_respondida, respondida), sugestao = coalesce(p_sugestao, sugestao)
     where id = p_id and email = v_email and criado_em > now() - interval '1 day' returning id into v_id;
    return v_id;
  end if;
  if (select count(*) from public.perguntas_feitas where email = v_email and criado_em > now() - interval '1 day') >= 500 then return null; end if;
  -- Caderno de 12 meses: sai o que passou do prazo (a tabela tem índice por data, é rápido)
  delete from public.perguntas_feitas where criado_em < now() - interval '12 months';
  insert into public.perguntas_feitas (pergunta, resposta, respondida, unidade, sugestao, email, quem)
  values (p_pergunta, p_resposta, coalesce(p_respondida, true), left(p_unidade, 80), p_sugestao, v_email,
          (select u.nome from public.usuarios_sistema u where lower(trim(u.email)) = v_email limit 1))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.perguntas_votar(p_id bigint, p_voto text, p_esperado text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.seg_pode('014'), false) then raise exception 'Sem permissão para usar a aba Perguntas.'; end if;
  update public.perguntas_feitas set voto = p_voto, esperado = coalesce(p_esperado, esperado)
   where id = p_id and email = lower(trim(auth.jwt() ->> 'email'));
  return found;
end;
$$;
revoke execute on function public.perguntas_gravar(text, text, boolean, text, text, bigint) from public, anon;
revoke execute on function public.perguntas_votar(bigint, text, text) from public, anon;
grant execute on function public.perguntas_gravar(text, text, boolean, text, text, bigint) to authenticated;
grant execute on function public.perguntas_votar(bigint, text, text) to authenticated;

-- ---------- O QUE O ADMIN ENSINOU ----------
-- Ler: conforme o público marcado (todos, só gestão, só Admin). Ensinar, mudar e apagar: só o Admin.
drop policy if exists perguntas_ensino_ver on public.perguntas_ensino;
create policy perguntas_ensino_ver on public.perguntas_ensino for select to authenticated using (
  (select public.seg_eh_global())
  or (publico = 'TODOS' and (select public.seg_papel()) is not null)
  or (publico = 'GESTAO' and (select public.seg_papel()) in ('MENTOR', 'LIDER')));
drop policy if exists perguntas_ensino_criar on public.perguntas_ensino;
create policy perguntas_ensino_criar on public.perguntas_ensino for insert to authenticated with check ((select public.seg_eh_global()));
drop policy if exists perguntas_ensino_mudar on public.perguntas_ensino;
create policy perguntas_ensino_mudar on public.perguntas_ensino for update to authenticated using ((select public.seg_eh_global())) with check ((select public.seg_eh_global()));
drop policy if exists perguntas_ensino_apagar on public.perguntas_ensino;
create policy perguntas_ensino_apagar on public.perguntas_ensino for delete to authenticated using ((select public.seg_eh_global()));

-- ---------- PERMISSÕES ----------
insert into public.permissoes_padrao (codigo, padrao, travada, rede, mudavel_para) values
  ('014', array['ADMIN', 'MENTOR', 'LIDER', 'RECEPCAO'], false, false, null),
  ('015', array['ADMIN'], true, false, null)
on conflict (codigo) do update set padrao = excluded.padrao, travada = excluded.travada, rede = excluded.rede, mudavel_para = excluded.mudavel_para;

notify pgrst, 'reload schema';

-- Conferência (MANDE ESTE RESULTADO): 2, 7, true, 2, cpf [número] e [e-mail]
select 'tabelas novas (2)' as item, count(*)::text as valor from pg_tables where schemaname = 'public' and tablename in ('perguntas_feitas', 'perguntas_ensino')
union all select 'regras de acesso (7)', count(*)::text from pg_policies where tablename in ('perguntas_feitas', 'perguntas_ensino')
union all select 'proteção ligada nas duas (true)', bool_and(relrowsecurity)::text from pg_class where relname in ('perguntas_feitas', 'perguntas_ensino')
union all select 'permissões 014 e 015 (2)', count(*)::text from public.permissoes_padrao where codigo in ('014', '015')
union all select 'esconde dado pessoal', public.perguntas_esconder('cpf 000.000.000-00 e nome@exemplo.com');
