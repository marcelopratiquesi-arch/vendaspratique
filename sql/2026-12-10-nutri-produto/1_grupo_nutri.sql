-- =====================================================================
-- NUTRI COMO PRODUTO NO CATÁLOGO · PASSO 1 · O BANCO OLHA O GRUPO (10/12/2026, Etapa 2)
-- NÃO MUDA NENHUM DADO (nenhuma venda, aluno, comissão nem item do catálogo).
-- Ensina as 4 funções abaixo a tratar como "plano" também o item que está no grupo
-- "Só Nutri adicional" (conta_como = 'NUTRI'), mesmo cadastrado como PRODUTO ou SERVIÇO.
-- Assim, quando o PRATIQUE NUTRI / NUTRI GYMPASS virarem Produto no catálogo:
--   · crm_migracao_alunos  → quem tem Nutri NÃO entra na Migração como "sem Nutri"
--   · crm_compras_de_plano → a compra do Nutri continua contando como "Migrou"
--   · listar_alunos_360    → a coluna Plano da Central de Alunos continua mostrando o Nutri
--   · planos_dos_alunos    → o aviso "também adquiriu há X dias" do Histórico continua olhando o Nutri
-- Enquanto nenhum item mudar de categoria, o resultado é EXATAMENTE o mesmo de antes.
-- Rodar DEPOIS do passo 0. Se algum trecho esperado não for achado 1 vez, PARA sem mudar nada.
-- Mesma regra da tela: grupo NUTRI manda (src/pages/AnaliseVendas/regrasGrupos.js).
-- =====================================================================

do $do$
declare
  v_def text;
  v_novo text;
  v_vezes int;
  t jsonb;
  f text;
  trocas jsonb := jsonb_build_array(
    jsonb_build_array('crm_compras_de_plano', $a$where lower(c.tipo) = 'plano'$a$,
      $b$where (lower(c.tipo) = 'plano' or c.grupo_id in (select g.id from public.catalogo_grupos g where g.conta_como = 'NUTRI'))$b$),
    jsonb_build_array('crm_migracao_alunos', $a$where lower(c.tipo) = 'plano'$a$,
      $b$where (lower(c.tipo) = 'plano' or c.grupo_id in (select g.id from public.catalogo_grupos g where g.conta_como = 'NUTRI'))$b$),
    jsonb_build_array('listar_alunos_360', $a$WHERE coalesce(lower(trim(cat.tipo::text)), 'plano') = 'plano'$a$,
      $b$WHERE (coalesce(lower(trim(cat.tipo::text)), 'plano') = 'plano' OR cat.grupo_id IN (SELECT g.id FROM public.catalogo_grupos g WHERE g.conta_como = 'NUTRI'))$b$),
    jsonb_build_array('planos_dos_alunos', $a$and lower(trim(k.tipo::text)) = 'plano')$a$,
      $b$and (lower(trim(k.tipo::text)) = 'plano' or k.grupo_id in (select g.id from public.catalogo_grupos g where g.conta_como = 'NUTRI')))$b$)
  );
begin
  if (select count(*) from public.seg_backup_nutri_produto_20261210) < 4 then
    raise exception 'Rode o passo 0 (cópia) antes deste.';
  end if;

  foreach f in array array['crm_compras_de_plano', 'crm_migracao_alunos', 'listar_alunos_360', 'planos_dos_alunos'] loop
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = f) <> 1 then
      raise exception 'A função % não existe ou existe em mais de uma versão. Nada foi mudado.', f;
    end if;
    select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = f;
    v_novo := v_def;
    for t in select * from jsonb_array_elements(trocas) loop
      if t->>0 = f then
        v_vezes := (length(v_novo) - length(replace(v_novo, t->>1, ''))) / greatest(length(t->>1), 1);
        if v_vezes <> 1 then
          raise exception 'Na função % o trecho esperado apareceu % vez(es) (tinha que ser 1). Nada foi mudado. Trecho: %', f, v_vezes, t->>1;
        end if;
        v_novo := replace(v_novo, t->>1, t->>2);
      end if;
    end loop;
    execute v_novo;
  end loop;
end
$do$;

-- Sinal para a tela: o catálogo só deixa passar o Nutri para Produto depois deste passo
create or replace function public.catalogo_nutri_por_grupo()
returns boolean language sql stable as $$ select true $$;
grant execute on function public.catalogo_nutri_por_grupo() to authenticated;

-- Conferência (só leitura). Tem que dar: quatro_funcoes_ajustadas = true
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('crm_compras_de_plano', 'crm_migracao_alunos', 'listar_alunos_360', 'planos_dos_alunos')
      and p.prosrc ilike '%catalogo_grupos%') = 4 as quatro_funcoes_ajustadas;
