-- Desfaz o passo 1 (só as funções; as mudanças de função já feitas continuam e se corrigem pela própria tela)
drop function if exists public.acesso_mudar_funcao(text, text, text, text, boolean, text, date, text, text);
drop function if exists public.acesso_funcao_sair(text, text, text);
drop function if exists public.acesso_funcao_entrar(text, text, text, text, text, text);
notify pgrst, 'reload schema';
