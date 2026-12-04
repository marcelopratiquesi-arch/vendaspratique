-- Desfaz o passo 1. As mudanças de unidade já feitas continuam (corrigem-se pela própria tela).
-- A tabela dos pedidos fica guardada como histórico (sem as funções ninguém a usa).
drop function if exists public.acesso_mover_unidade(text, text, text, text, boolean, boolean, text, text, date, text);
drop function if exists public.acesso_mover_responder(bigint, boolean, text, text, date, text);
drop function if exists public.acesso_mover_cancelar(bigint);
drop function if exists public.acesso_mover_listar();
drop function if exists public.acesso_mover_executar(text, text, text, text, boolean, boolean, text, text, date, text, text);
notify pgrst, 'reload schema';
