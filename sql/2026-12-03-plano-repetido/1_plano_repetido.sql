-- =====================================================================
-- PLANO REPETIDO (decisão do dono, 03/12/2026)
-- NÃO altera nenhuma venda nem comissão. Cria:
--   a) índice por CPF nas vendas (para a busca ficar leve);
--   b) tabela nova só para o MOTIVO de quem lançou plano repetido;
--   c) consulta segura das compras de PLANO por CPF na rede (sem valor e sem comissão).
-- Pode rodar mais de uma vez.
-- =====================================================================

create index if not exists vendas_cpf_idx on public.vendas (cpf);

create table if not exists public.vendas_repeticao_motivo (
  id bigint generated always as identity primary key,
  venda_id text not null unique,
  motivo text not null,
  detalhe text,
  informado_por text,
  email text not null default lower(auth.jwt() ->> 'email'),
  criado_em timestamptz not null default now()
);

alter table public.vendas_repeticao_motivo enable row level security;

-- Funcionário logado grava o motivo; ninguém altera nem apaga. Só o Admin lê direto (backup).
drop policy if exists repeticao_criar on public.vendas_repeticao_motivo;
create policy repeticao_criar on public.vendas_repeticao_motivo for insert to authenticated
  with check ((select public.seg_papel()) is not null and email = lower(auth.jwt() ->> 'email'));

drop policy if exists repeticao_ver on public.vendas_repeticao_motivo;
create policy repeticao_ver on public.vendas_repeticao_motivo for select to authenticated
  using ((select public.seg_eh_global()));

grant select, insert on public.vendas_repeticao_motivo to authenticated;

create or replace function public.planos_dos_alunos(p_cpfs text[])
returns table (id text, cpf text, produto text, data text, created_at timestamptz, unidade text,
               vendedor text, motivo text, detalhe text, informado_por text)
language sql stable security definer set search_path = public as $$
  with pedidos as (
    select regexp_replace(c, '\D', '', 'g') as digitos
    from unnest(coalesce(p_cpfs, array[]::text[])) c
    limit 200
  ),
  formas as (
    select digitos as forma from pedidos where length(digitos) = 11
    union
    select regexp_replace(digitos, '(\d{3})(\d{3})(\d{3})(\d{2})', '\1.\2.\3-\4') from pedidos where length(digitos) = 11
  )
  select v.id::text, regexp_replace(v.cpf::text, '\D', '', 'g'), v.produto::text, v.data::text, v.created_at::timestamptz,
         v.unidade::text, v.vendedor::text, m.motivo, m.detalhe, m.informado_por
  from public.vendas v
  left join public.vendas_repeticao_motivo m on m.venda_id = v.id::text
  where (select public.seg_papel()) is not null
    and v.cpf = any (array(select forma from formas))
    and exists (select 1 from public.catalogo k
                where upper(trim(k.nome::text)) = upper(trim(v.produto::text)) and lower(trim(k.tipo::text)) = 'plano')
$$;

revoke execute on function public.planos_dos_alunos(text[]) from public, anon;
grant execute on function public.planos_dos_alunos(text[]) to authenticated;

-- Conferência (esperado: tudo true)
select 'índice por CPF' as item, exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'vendas_cpf_idx') as ok
union all select 'tabela do motivo', to_regclass('public.vendas_repeticao_motivo') is not null
union all select 'proteção ligada', (select relrowsecurity from pg_class where oid = 'public.vendas_repeticao_motivo'::regclass)
union all select 'consulta segura', exists (select 1 from pg_proc where proname = 'planos_dos_alunos');
