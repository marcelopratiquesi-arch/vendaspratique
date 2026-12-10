-- =====================================================================
-- DOCUMENTO DE FORA DO BRASIL · PASSO 1 · REGRA NO BANCO (10/12/2026, decisões do dono 1-B, 2-A, 3-A, 4-B)
-- NÃO MUDA NENHUM DADO (nenhuma venda, aluno ou comissão). Só ensina as funções a aceitar,
-- além do CPF, o documento de fora guardado com a sigla do país:
--   US + SSN (9 números) · AR + DNI (7 ou 8) · PP + passaporte (5 a 9 letras/números)
-- Para o CPF brasileiro o resultado é EXATAMENTE o mesmo de antes.
-- Rodar DEPOIS do passo 0. Se algum trecho esperado não for achado, o passo PARA sem mudar nada.
-- Mesma regra da tela: src/components/documento.js (mudou uma, mudar a outra).
-- =====================================================================

-- 1) A regra: como o documento fica guardado (sem sigla = CPF, só números)
create or replace function public.doc_chave(p text)
returns text language sql immutable as $$
  select case
    when upper(btrim(coalesce(p, ''))) ~ '^(US|AR)' and regexp_replace(substr(upper(btrim(p)), 3), '\D', '', 'g') <> ''
      then substr(upper(btrim(p)), 1, 2) || regexp_replace(substr(upper(btrim(p)), 3), '\D', '', 'g')
    when upper(btrim(coalesce(p, ''))) ~ '^PP' and regexp_replace(substr(upper(btrim(p)), 3), '[^A-Z0-9]', '', 'g') <> ''
      then 'PP' || regexp_replace(substr(upper(btrim(p)), 3), '[^A-Z0-9]', '', 'g')
    else regexp_replace(coalesce(p, ''), '\D', '', 'g')
  end
$$;

-- 2) "Completo": CPF com 11 números, ou documento de fora no formato do país
create or replace function public.doc_completo(p text)
returns boolean language sql immutable as $$
  select case left(public.doc_chave(p), 2)
    when 'US' then public.doc_chave(p) ~ '^US\d{9}$'
                   and substr(public.doc_chave(p), 3) !~ '^(\d)\1+$'
                   and substr(public.doc_chave(p), 3, 3) not in ('000', '666')
                   and substr(public.doc_chave(p), 6, 2) <> '00'
                   and substr(public.doc_chave(p), 8, 4) <> '0000'
    when 'AR' then public.doc_chave(p) ~ '^AR\d{7,8}$' and substr(public.doc_chave(p), 3) !~ '^(\d)\1+$'
    when 'PP' then public.doc_chave(p) ~ '^PP[A-Z0-9]{5,9}$' and substr(public.doc_chave(p), 3) ~ '\d'
                   and substr(public.doc_chave(p), 3) !~ '^(.)\1+$'
    else length(public.doc_chave(p)) = 11
  end
$$;

grant execute on function public.doc_chave(text) to authenticated;
grant execute on function public.doc_completo(text) to authenticated;

-- 3) Troca só os trechos do CPF no texto que JÁ ESTÁ no banco (cada trecho tem que aparecer 1 vez)
do $do$
declare
  r record;
  v_def text;
  v_novo text;
  v_vezes int;
  trocas jsonb := jsonb_build_array(
    -- aluno_cpf_valido: documento de fora é conferido pelo formato do país
    jsonb_build_array('aluno_cpf_valido', $a$if length(c) <> 11 or$a$,
      $b$if public.doc_chave(p_cpf) ~ '^(US|AR|PP)' then return public.doc_completo(p_cpf); end if; if length(c) <> 11 or$b$),
    -- vendas_do_aluno (ficha do aluno)
    jsonb_build_array('vendas_do_aluno', $a$and length(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g')) = 11$a$,
      $b$and public.doc_completo(p_cpf)$b$),
    jsonb_build_array('vendas_do_aluno', $a$v.cpf::text in (regexp_replace(p_cpf, '\D', '', 'g'), coalesce(nullif(trim(p_cpf_formatado), ''), regexp_replace(p_cpf, '\D', '', 'g')))$a$,
      $b$v.cpf::text in (public.doc_chave(p_cpf), coalesce(nullif(trim(p_cpf_formatado), ''), public.doc_chave(p_cpf)))$b$),
    -- planos_dos_alunos (aviso de plano repetido)
    jsonb_build_array('planos_dos_alunos', $a$select regexp_replace(c, '\D', '', 'g') as digitos$a$,
      $b$select public.doc_chave(c) as digitos$b$),
    jsonb_build_array('planos_dos_alunos', $a$select digitos as forma from pedidos where length(digitos) = 11$a$,
      $b$select digitos as forma from pedidos where public.doc_completo(digitos)$b$),
    jsonb_build_array('planos_dos_alunos', $a$select v.id::text, regexp_replace(v.cpf::text, '\D', '', 'g'), v.produto$a$,
      $b$select v.id::text, public.doc_chave(v.cpf::text), v.produto$b$),
    -- excluir_aluno_seguro (não deixa apagar aluno com venda)
    jsonb_build_array('excluir_aluno_seguro', $a$v_cpf_limpo := regexp_replace(coalesce(v_aluno.cpf::text, ''), '\D', '', 'g');$a$,
      $b$v_cpf_limpo := public.doc_chave(v_aluno.cpf::text);$b$),
    jsonb_build_array('excluir_aluno_seguro', $a$if length(v_cpf_limpo) = 11 then$a$,
      $b$if public.doc_completo(v_cpf_limpo) then$b$),
    jsonb_build_array('excluir_aluno_seguro', $a$where regexp_replace(coalesce(cpf::text, ''), '\D', '', 'g') = v_cpf_limpo;$a$,
      $b$where public.doc_chave(cpf::text) = v_cpf_limpo;$b$),
    -- corrigir_cpf_aluno e a prévia (09/12/2026)
    jsonb_build_array('corrigir_cpf_aluno', $a$regexp_replace(coalesce(p_cpf_novo, ''), '\D', '', 'g')$a$,
      $b$public.doc_chave(p_cpf_novo)$b$),
    jsonb_build_array('corrigir_cpf_aluno', $a$select regexp_replace(coalesce(cpf, ''), '\D', '', 'g'), nome into$a$,
      $b$select public.doc_chave(cpf), nome into$b$),
    jsonb_build_array('corrigir_cpf_aluno_previa', $a$regexp_replace(coalesce(p_cpf_novo, ''), '\D', '', 'g')$a$,
      $b$public.doc_chave(p_cpf_novo)$b$),
    jsonb_build_array('corrigir_cpf_aluno_previa', $a$select regexp_replace(coalesce(cpf, ''), '\D', '', 'g'), nome into$a$,
      $b$select public.doc_chave(cpf), nome into$b$),
    -- listar_alunos_360 (último plano na lista de Alunos)
    jsonb_build_array('listar_alunos_360', $a$regexp_replace(coalesce(v.cpf::text, ''), '\D', '', 'g') AS cpf_digitos$a$,
      $b$public.doc_chave(v.cpf::text) AS cpf_digitos$b$),
    jsonb_build_array('listar_alunos_360', $a$WHERE length(vp.cpf_digitos) = 11$a$,
      $b$WHERE public.doc_completo(vp.cpf_digitos)$b$),
    jsonb_build_array('listar_alunos_360', $a$ON length(regexp_replace(coalesce(ba.cpf, ''), '\D', '', 'g')) = 11$a$,
      $b$ON public.doc_completo(ba.cpf)$b$),
    jsonb_build_array('listar_alunos_360', $a$AND uc.cpf_digitos = regexp_replace(ba.cpf, '\D', '', 'g')$a$,
      $b$AND uc.cpf_digitos = public.doc_chave(ba.cpf)$b$),
    -- crm_compras_de_plano (venda de plano fecha o contato do CRM)
    jsonb_build_array('crm_compras_de_plano', $a$select distinct regexp_replace(coalesce(c, ''), '\D', '', 'g') as cpf$a$,
      $b$select distinct public.doc_chave(c) as cpf$b$),
    jsonb_build_array('crm_compras_de_plano', $a$select regexp_replace(coalesce(v.cpf, ''), '\D', '', 'g')::text,$a$,
      $b$select public.doc_chave(v.cpf)::text,$b$),
    jsonb_build_array('crm_compras_de_plano', $a$and regexp_replace(coalesce(v.cpf, ''), '\D', '', 'g') in (select c.cpf from cpfs c where length(c.cpf) = 11)$a$,
      $b$and public.doc_chave(v.cpf) in (select c.cpf from cpfs c where public.doc_completo(c.cpf))$b$),
    -- CRM: contatos na ficha do aluno, CPF já no CRM e "Não contatar" pelo CPF
    jsonb_build_array('crm_contatos_do_aluno', $a$regexp_replace(coalesce(l.cpf::text, ''), '\D', '', 'g') = p_cpf)$a$,
      $b$public.doc_chave(l.cpf::text) = public.doc_chave(p_cpf))$b$),
    jsonb_build_array('crm_cpfs_existentes', $a$select regexp_replace(l.cpf::text, '\D', '', 'g'), l.nome::text$a$,
      $b$select public.doc_chave(l.cpf::text), l.nome::text$b$),
    jsonb_build_array('crm_cpfs_existentes', $a$and regexp_replace(l.cpf::text, '\D', '', 'g') = any(p_cpfs);$a$,
      $b$and public.doc_chave(l.cpf::text) = any(p_cpfs);$b$),
    jsonb_build_array('nc_bloqueado', $a$(select regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g') as cpf, nc_chave_telefone(p_telefone) as tel) p$a$,
      $b$(select public.doc_chave(p_cpf) as cpf, nc_chave_telefone(p_telefone) as tel) p$b$)
  );
  t jsonb;
  v_funcoes text[] := array['aluno_cpf_valido', 'vendas_do_aluno', 'planos_dos_alunos', 'excluir_aluno_seguro',
                            'corrigir_cpf_aluno', 'corrigir_cpf_aluno_previa', 'listar_alunos_360', 'crm_compras_de_plano',
                            'crm_contatos_do_aluno', 'crm_cpfs_existentes', 'nc_bloqueado'];
  f text;
begin
  if (select count(*) from public.seg_backup_doc_estrangeiro_20261210) < 11 then
    raise exception 'Rode o passo 0 (cópia) antes deste.';
  end if;

  foreach f in array v_funcoes loop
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

-- 4) Conferência (só leitura). Tudo tem que dar true.
select
  public.doc_chave('123.456.789-09') = '12345678909'      as cpf_igual_a_antes,
  public.doc_chave('us-123-45-6789') = 'US123456789'     as ssn_guardado_com_sigla,
  public.doc_completo('US123456789')                      as ssn_completo,
  not public.doc_completo('US000456789')                  as ssn_errado_recusado,
  public.doc_completo('AR1234567')                        as dni_completo,
  public.doc_completo('PPAB1234567')                      as passaporte_completo,
  public.aluno_cpf_valido('US123456789')                  as correcao_aceita_ssn,
  not public.aluno_cpf_valido('12345678900')              as cpf_errado_continua_recusado,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('aluno_cpf_valido', 'vendas_do_aluno', 'planos_dos_alunos', 'excluir_aluno_seguro',
                        'corrigir_cpf_aluno', 'corrigir_cpf_aluno_previa', 'listar_alunos_360', 'crm_compras_de_plano',
                        'crm_contatos_do_aluno', 'crm_cpfs_existentes', 'nc_bloqueado')
      and p.prosrc like '%doc_c%') = 11                   as onze_funcoes_ajustadas;
