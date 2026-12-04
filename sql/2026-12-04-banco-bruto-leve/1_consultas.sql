-- =====================================================================
-- PASSO 1 — BANCO BRUTO LEVE (04/12/2026). Cole tudo e clique em Run.
-- Cria DUAS consultas que só LEEM. Nenhum contato é alterado, apagado ou movido.
-- Cada pessoa continua vendo só o que a regra de acesso já deixa (security invoker).
-- Precisa do crm_telefone_utilizavel (sql/2026-11-27-telefones, passo 1, já rodado).
-- Rodar ANTES de publicar o site. Desfazer: 9_desfazer.sql
-- =====================================================================

-- Banco Bruto de UMA unidade: sem dona, não arquivado, fora das abas Migração/Resgate/Wellhub
-- p_filtro: TODOS | BONS (dá para distribuir) | ERRADOS (número errado)
create or replace function public.crm_banco_bruto(
    p_unidade text,
    p_busca text default '',
    p_filtro text default 'TODOS',
    p_antigos boolean default false,
    p_limite int default 50,
    p_offset int default 0,
    p_so_ids boolean default false
) returns jsonb language sql stable security invoker set search_path = public as $$
    with termo as (
        select translate(upper(regexp_replace(trim(coalesce(p_busca, '')), '\s+', ' ', 'g')),
                         'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
                         'AAAAAEEEEIIIIOOOOOUUUUCNAAAAAEEEEIIIIOOOOOUUUUCN') as nome,
               regexp_replace(coalesce(p_busca, ''), '\D', '', 'g') as numeros
    ),
    banco as materialized (
        select l.id, l.created_at, l.nome, l.cpf, l.telefone,
               public.crm_telefone_utilizavel(l.telefone) as bom
        from public.leads l
        where upper(trim(l.unidade)) = upper(trim(p_unidade))
          and l.puxado_em is null
          and coalesce(l.status, '') <> 'Arquivado'
          and upper(coalesce(l.tipo_lead, '')) not in ('MIGRACAO', 'RESGATE', 'WELLHUB')
    ),
    achados as (
        select b.id, b.created_at
        from banco b, termo t
        where (p_filtro = 'TODOS' or (p_filtro = 'BONS' and b.bom) or (p_filtro = 'ERRADOS' and not b.bom))
          and (t.nome = ''
               or translate(upper(regexp_replace(trim(coalesce(b.nome, '')), '\s+', ' ', 'g')),
                            'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
                            'AAAAAEEEEIIIIOOOOOUUUUCNAAAAAEEEEIIIIOOOOOUUUUCN') like '%' || t.nome || '%'
               or (length(t.numeros) >= 3 and (
                    regexp_replace(coalesce(b.cpf, ''), '\D', '', 'g') like '%' || t.numeros || '%'
                    or regexp_replace(coalesce(b.telefone, ''), '\D', '', 'g') like '%' || t.numeros || '%')))
    ),
    pagina as (
        select a.id,
               row_number() over (order by
                    case when p_antigos then a.created_at end asc,
                    case when not p_antigos then a.created_at end desc,
                    a.id) as ordem
        from achados a
        order by ordem
        limit greatest(p_limite, 0) offset greatest(p_offset, 0)
    )
    select jsonb_build_object(
        'geral',   (select count(*) from banco),
        'errados', (select count(*) from banco where not bom),
        'total',   (select count(*) from achados),
        'ids',     case when p_so_ids then (select coalesce(jsonb_agg(p.id order by p.ordem), '[]'::jsonb) from pagina p) else '[]'::jsonb end,
        'linhas',  case when p_so_ids then '[]'::jsonb else
                       (select coalesce(jsonb_agg(to_jsonb(l) order by p.ordem), '[]'::jsonb)
                          from pagina p join public.leads l on l.id = p.id) end
    )
$$;

-- Smart Paste: quais CPFs e telefones da lista colada já estão no Banco Bruto desta unidade
create or replace function public.crm_banco_bruto_repetidos(p_unidade text, p_cpfs text[], p_telefones text[])
returns jsonb language sql stable security invoker set search_path = public as $$
    with banco as materialized (
        select regexp_replace(coalesce(l.cpf, ''), '\D', '', 'g') as cpf,
               regexp_replace(coalesce(l.telefone, ''), '\D', '', 'g') as tel
        from public.leads l
        where upper(trim(l.unidade)) = upper(trim(p_unidade))
          and l.puxado_em is null
          and coalesce(l.status, '') <> 'Arquivado'
    )
    select jsonb_build_object(
        'cpfs',      (select coalesce(jsonb_agg(distinct b.cpf), '[]'::jsonb) from banco b where length(b.cpf) = 11 and b.cpf = any(p_cpfs)),
        'telefones', (select coalesce(jsonb_agg(distinct b.tel), '[]'::jsonb) from banco b where length(b.tel) >= 10 and b.tel = any(p_telefones))
    )
$$;

revoke all on function public.crm_banco_bruto(text, text, text, boolean, int, int, boolean) from public, anon;
revoke all on function public.crm_banco_bruto_repetidos(text, text[], text[]) from public, anon;
grant execute on function public.crm_banco_bruto(text, text, text, boolean, int, int, boolean) to authenticated;
grant execute on function public.crm_banco_bruto_repetidos(text, text[], text[]) to authenticated;

-- CONFERÊNCIA (pode mandar o print: não tem nome nem telefone)
select count(*) as consultas_criadas_tem_que_ser_2
from pg_proc where pronamespace = 'public'::regnamespace and proname in ('crm_banco_bruto', 'crm_banco_bruto_repetidos');
