-- Tira a função. Os acessos temporários já liberados continuam (encerrar em Acessos → Temporários).
drop function if exists public.acesso_aprovar_temporario(bigint, text, date);
notify pgrst, 'reload schema';
