-- =====================================================================
-- TESTE · PASSO 3 (só leitura, não muda nada). Rodar depois dos passos 1 e 2.
-- Para cada nível, escolhe um login ativo e mostra o que o BANCO deixa esse login usar.
-- Esperado: Perguntas (014) = true para todos, a não ser que você tenha bloqueado; Ensinar (015) = true só no Admin.
-- =====================================================================
with um as (
  select distinct on (upper(role)) upper(role) as nivel, email from public.usuarios_sistema
  where coalesce(status, 'ATIVO') = 'ATIVO' and upper(role) in ('ADMIN', 'MENTOR', 'LIDER', 'RECEPCAO') order by upper(role), email)
select nivel, public.seg_pode_de(email, nivel, '014') as pode_perguntar, public.seg_pode_de(email, nivel, '015') as pode_ensinar from um order by nivel;
