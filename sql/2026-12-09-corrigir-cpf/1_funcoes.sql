-- =====================================================================
-- CORRIGIR CPF DO ALUNO · PASSO 1 · FUNÇÕES (09/12/2026, decisão do dono)
-- Rodar DEPOIS do passo 0. NÃO muda nenhum dado sozinho: só cria as funções
-- que a janela do aluno usa quando alguém corrige um CPF.
--
-- Decisões do dono: 1-A leva junto vendas, avaliações e CRM · 2-A motivo obrigatório
-- · 3-A CPF novo de outro aluno = bloqueia (juntar é com o Admin)
-- · 4-B pode mesmo em mês com comissão já aprovada (só o CPF muda, valor e comissão não)
-- · 5-A qualquer login, qualquer unidade (o cadastro é um só para a rede).
--
--   aluno_cpf_valido(cpf)                         confere os dígitos do CPF
--   corrigir_cpf_aluno_previa(aluno, cpf_novo)    só conta o que vai junto (não muda nada)
--   corrigir_cpf_aluno(aluno, cpf_novo, motivo)   faz a troca e registra em alunos_auditoria
--   vendas_trava_pagamento()                      ganha UMA exceção: troca só do CPF do
--                                                 aluno feita por corrigir_cpf_aluno
-- =====================================================================

-- ---------- 1. CPF válido (mesma conta do validarCPF da tela) ----------
create or replace function public.aluno_cpf_valido(p_cpf text)
returns boolean
language plpgsql
immutable
set search_path to 'public'
as $$
declare
  c text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  soma int; resto int; i int;
begin
  if length(c) <> 11 or c ~ '^(\d)\1{10}$' then return false; end if;
  soma := 0;
  for i in 1..9 loop soma := soma + substr(c, i, 1)::int * (11 - i); end loop;
  resto := (soma * 10) % 11; if resto >= 10 then resto := 0; end if;
  if resto <> substr(c, 10, 1)::int then return false; end if;
  soma := 0;
  for i in 1..10 loop soma := soma + substr(c, i, 1)::int * (12 - i); end loop;
  resto := (soma * 10) % 11; if resto >= 10 then resto := 0; end if;
  return resto = substr(c, 11, 1)::int;
end $$;

-- ---------- 2. Prévia: o que vai junto (não muda nada) ----------
create or replace function public.corrigir_cpf_aluno_previa(p_aluno_id uuid, p_cpf_novo text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_novo text := regexp_replace(coalesce(p_cpf_novo, ''), '\D', '', 'g');
  v_novo_p text;
  v_antigo text; v_antigo_p text; v_nome text; v_conflito text;
begin
  if public.seg_papel() is null then
    raise exception 'Sem permissão: só funcionários com login ativo podem corrigir CPF.';
  end if;
  if not public.aluno_cpf_valido(v_novo) then
    return jsonb_build_object('ok', false, 'erro', 'CPF_INVALIDO');
  end if;
  v_novo_p := regexp_replace(v_novo, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4');

  select regexp_replace(coalesce(cpf, ''), '\D', '', 'g'), nome into v_antigo, v_nome
  from public.alunos where id = p_aluno_id;
  if not found then return jsonb_build_object('ok', false, 'erro', 'ALUNO_NAO_ENCONTRADO'); end if;
  if v_antigo = v_novo then return jsonb_build_object('ok', false, 'erro', 'CPF_IGUAL'); end if;
  v_antigo_p := regexp_replace(v_antigo, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4');

  select nome into v_conflito from public.alunos
  where id <> p_aluno_id and cpf in (v_novo, v_novo_p) limit 1;
  if v_conflito is not null then
    return jsonb_build_object('ok', false, 'erro', 'CPF_DE_OUTRO_ALUNO', 'conflito_nome', v_conflito);
  end if;

  return jsonb_build_object(
    'ok', true,
    'nome', v_nome,
    'cpf_antigo', v_antigo,
    'cpf_novo', v_novo,
    'vendas', (select count(*) from public.vendas where cpf in (v_antigo, v_antigo_p)),
    'avaliacoes', (select count(*) from public.avaliacoes_realizadas where cpf in (v_antigo, v_antigo_p)),
    'contatos_crm', (select count(*) from public.leads where cpf in (v_antigo, v_antigo_p)),
    'contato_crm_ja_existe', exists (select 1 from public.leads where cpf in (v_novo, v_novo_p)),
    'nao_contatar', (select count(*) from public.crm_nao_contatar where cpf in (v_antigo, v_antigo_p))
  );
end $$;

-- ---------- 3. A correção ----------
create or replace function public.corrigir_cpf_aluno(p_aluno_id uuid, p_cpf_novo text, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_novo text := regexp_replace(coalesce(p_cpf_novo, ''), '\D', '', 'g');
  v_novo_p text;
  v_antigo text; v_antigo_p text; v_nome text; v_conflito text;
  v_email text := coalesce(auth.jwt() ->> 'email', current_user);
  v_quem text;
  n_vendas int := 0; n_aval int := 0; n_lixeira int := 0; n_leads int := 0; n_nc int := 0; n_dup int := 0;
  v_lead_pulado boolean := false;
begin
  if public.seg_papel() is null then
    raise exception 'Sem permissão: só funcionários com login ativo podem corrigir CPF.';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Escreva o motivo da correção do CPF.';
  end if;
  if not public.aluno_cpf_valido(v_novo) then
    raise exception 'O CPF novo não é válido.';
  end if;
  v_novo_p := regexp_replace(v_novo, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4');

  -- Trava a linha do aluno enquanto corrige (duas pessoas ao mesmo tempo não se atropelam)
  select regexp_replace(coalesce(cpf, ''), '\D', '', 'g'), nome into v_antigo, v_nome
  from public.alunos where id = p_aluno_id for update;
  if not found then raise exception 'Aluno não encontrado.'; end if;
  if v_antigo = v_novo then raise exception 'O CPF novo é igual ao atual.'; end if;
  v_antigo_p := regexp_replace(v_antigo, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4');

  select nome into v_conflito from public.alunos
  where id <> p_aluno_id and cpf in (v_novo, v_novo_p) limit 1;
  if v_conflito is not null then
    raise exception 'O CPF % já é de %. Se for a mesma pessoa, peça ao Admin para juntar os cadastros.', v_novo_p, v_conflito;
  end if;

  select nome into v_quem from public.usuarios_sistema where lower(email) = lower(v_email) limit 1;

  -- Libera, só nesta transação, a troca do CPF do aluno em venda de mês já pago (decisão 4-B)
  perform set_config('app.corrigindo_cpf', 'sim', true);

  update public.alunos
     set cpf = v_novo, updated_at = now(),
         atualizado_por_nome = coalesce(v_quem, v_email), atualizado_por_email = v_email
   where id = p_aluno_id;

  update public.vendas set cpf = v_novo where cpf in (v_antigo, v_antigo_p);
  get diagnostics n_vendas = row_count;

  update public.avaliacoes_realizadas set cpf = v_novo where cpf in (v_antigo, v_antigo_p);
  get diagnostics n_aval = row_count;

  update public.avaliacoes_lixeira set cpf = v_novo where cpf in (v_antigo, v_antigo_p);
  get diagnostics n_lixeira = row_count;

  -- Contato do CRM: o CPF é único na tabela. Se já existe contato com o CPF novo, o antigo fica como está.
  if exists (select 1 from public.leads where cpf in (v_novo, v_novo_p)) then
    v_lead_pulado := exists (select 1 from public.leads where cpf in (v_antigo, v_antigo_p));
  else
    update public.leads set cpf = v_novo
     where id = (select id from public.leads where cpf in (v_antigo, v_antigo_p) order by (cpf = v_antigo) desc limit 1);
    get diagnostics n_leads = row_count;
  end if;

  update public.crm_nao_contatar set cpf = v_novo where cpf in (v_antigo, v_antigo_p);
  get diagnostics n_nc = row_count;

  -- "Não é duplicidade" já marcado no Histórico continua valendo (a chave tem o CPF)
  update public.vendas_duplicidade_legitima
     set chave = replace(chave, '|' || v_antigo || '|', '|' || v_novo || '|')
   where chave like '%|' || v_antigo || '|%';
  get diagnostics n_dup = row_count;

  perform set_config('app.corrigindo_cpf', '', true);

  insert into public.alunos_auditoria
    (acao, aluno_id, cpf_afetado, nome_aluno, dados_antigos, dados_novos, motivo,
     executado_por_nome, executado_por_email, executado_por_role, unidade_contexto, created_at)
  values
    ('CORRIGIR_CPF', p_aluno_id, v_antigo, v_nome,
     jsonb_build_object('cpf', v_antigo),
     jsonb_build_object('cpf', v_novo, 'vendas', n_vendas, 'avaliacoes', n_aval, 'avaliacoes_lixeira', n_lixeira,
                        'contatos_crm', n_leads, 'contato_crm_pulado', v_lead_pulado, 'nao_contatar', n_nc,
                        'duplicidade_legitima', n_dup),
     trim(p_motivo), coalesce(v_quem, v_email), v_email, public.seg_papel(), public.seg_unidade(), now());

  return jsonb_build_object('ok', true, 'cpf_antigo', v_antigo, 'cpf_novo', v_novo,
    'vendas', n_vendas, 'avaliacoes', n_aval + n_lixeira, 'contatos_crm', n_leads,
    'contato_crm_pulado', v_lead_pulado, 'nao_contatar', n_nc);
end $$;

revoke all on function public.corrigir_cpf_aluno_previa(uuid, text) from public, anon;
revoke all on function public.corrigir_cpf_aluno(uuid, text, text) from public, anon;
grant execute on function public.corrigir_cpf_aluno_previa(uuid, text) to authenticated;
grant execute on function public.corrigir_cpf_aluno(uuid, text, text) to authenticated;

-- ---------- 4. Trava de pagamento: mesma de antes + a exceção da correção de CPF ----------
create or replace function public.vendas_trava_pagamento()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_setor text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    -- Só o CPF do vendedor mudou (passo 1 de 11/11/2026): pode, não mexe em dinheiro
    if tg_op = 'UPDATE' and (to_jsonb(new) - 'vendedor_cpf') = (to_jsonb(old) - 'vendedor_cpf') then return new; end if;
    -- Correção do CPF do aluno pela função corrigir_cpf_aluno (09/12/2026): só o CPF muda, não mexe em dinheiro
    if tg_op = 'UPDATE' and coalesce(current_setting('app.corrigindo_cpf', true), '') = 'sim'
       and (to_jsonb(new) - 'cpf' - 'vendedor_cpf') = (to_jsonb(old) - 'cpf' - 'vendedor_cpf') then return new; end if;
    if exists (select 1 from public.comissoes_pagamentos p
               where p.ativo and upper(trim(p.unidade)) = upper(trim(old.unidade)) and p.mes = left(old.data::text, 7)
                 and (p.setor is null or old.id = any (p.venda_ids))) then
      raise exception 'A venda % é de % · % e o pagamento dela já foi aprovado: não pode ser alterada nem apagada. Para corrigir, peça ao Admin para reabrir o pagamento.',
        old.id, upper(trim(old.unidade)), left(old.data::text, 7);
    end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    if exists (select 1 from public.comissoes_pagamentos p
               where p.ativo and upper(trim(p.unidade)) = upper(trim(new.unidade)) and p.mes = left(new.data::text, 7)
                 and p.setor is null) then
      raise exception 'O pagamento de % · % já foi aprovado: não dá para lançar nem mover venda para esse mês. Para corrigir, peça ao Admin para reabrir o pagamento.',
        upper(trim(new.unidade)), left(new.data::text, 7);
    end if;
    -- Venda nova, ou venda que mudou de unidade, mês ou vendedor: não pode cair num setor já pago
    if tg_op = 'INSERT'
       or upper(trim(new.unidade)) is distinct from upper(trim(old.unidade))
       or left(new.data::text, 7) is distinct from left(old.data::text, 7)
       or new.vendedor is distinct from old.vendedor
       or new.vendedor_cpf is distinct from old.vendedor_cpf then
      if exists (select 1 from public.comissoes_pagamentos p
                 where p.ativo and upper(trim(p.unidade)) = upper(trim(new.unidade)) and p.mes = left(new.data::text, 7)
                   and p.setor is not null) then
        v_setor := public.equipe_setor_chave(new.vendedor, new.vendedor_cpf, new.unidade);
        if exists (select 1 from public.comissoes_pagamentos p
                   where p.ativo and upper(trim(p.unidade)) = upper(trim(new.unidade)) and p.mes = left(new.data::text, 7)
                     and p.setor = v_setor) then
          raise exception 'O pagamento do setor de % em % · % já foi aprovado: não dá para lançar nem mover venda dessa pessoa para esse mês. Para corrigir, peça ao Admin para reabrir o pagamento do setor.',
            coalesce(new.vendedor, '(sem vendedor)'), upper(trim(new.unidade)), left(new.data::text, 7);
        end if;
      end if;
    end if;
    return new;
  end if;
  return old;
end;
$function$;

-- Conferência: as 3 funções novas existem e a trava tem a exceção
select
  (select count(*) from pg_proc where proname in ('aluno_cpf_valido', 'corrigir_cpf_aluno_previa', 'corrigir_cpf_aluno')) as funcoes_novas, -- tem que dar 3
  (select pg_get_functiondef(oid) like '%corrigindo_cpf%' from pg_proc where proname = 'vendas_trava_pagamento') as trava_com_excecao, -- true
  public.aluno_cpf_valido('52998224725') as teste_cpf_bom,  -- true
  public.aluno_cpf_valido('11111111111') as teste_cpf_ruim; -- false
