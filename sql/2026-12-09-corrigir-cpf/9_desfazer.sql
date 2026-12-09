-- =====================================================================
-- CORRIGIR CPF DO ALUNO · DESFAZER (só se precisar)
-- Apaga as funções novas e volta a trava de pagamento ao texto de antes (09/12/2026).
-- Depois disso a janela do aluno volta a bloquear o CPF (avisa que falta o SQL).
-- ATENÇÃO: CPFs que já foram corrigidos continuam corrigidos. A lista está em
-- alunos_auditoria (acao = 'CORRIGIR_CPF') e o CPF de antes em alunos_cpf_backup_20261209.
-- =====================================================================

drop function if exists public.corrigir_cpf_aluno(uuid, text, text);
drop function if exists public.corrigir_cpf_aluno_previa(uuid, text);
drop function if exists public.aluno_cpf_valido(text);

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

select (select count(*) from pg_proc where proname in ('aluno_cpf_valido', 'corrigir_cpf_aluno_previa', 'corrigir_cpf_aluno')) as funcoes_que_sobraram, -- 0
       (select pg_get_functiondef(oid) like '%corrigindo_cpf%' from pg_proc where proname = 'vendas_trava_pagamento') as trava_com_excecao; -- false
